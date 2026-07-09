package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/shirou/gopsutil/v3/cpu"
	"github.com/shirou/gopsutil/v3/disk"
	"github.com/shirou/gopsutil/v3/host"
	"github.com/shirou/gopsutil/v3/mem"
)

// AgentVersion is reported to the backend on every heartbeat so the
// dashboard can flag devices running an outdated agent.
const AgentVersion = "1.1.0"

// InstallTokenPlaceholder is a fixed-length string that the backend
// binary-patches at download time (see backend/src/installer/installer.service.ts)
// to embed a real, per-customer install token into this compiled binary.
const InstallTokenPlaceholder = "27f1ae0c-faf1-438e-a61e-69d1b1e43c7b" + "00000000000000000000000000000000"

func installToken() string {
	return strings.TrimRight(InstallTokenPlaceholder, "\x00")
}

func backendURL() string {
	if v := os.Getenv("RMM_BACKEND_URL"); v != "" {
		return v
	}
	return "http://localhost:4000/api"
}

type agentState struct {
	DeviceID string `json:"deviceId"`
	APIKey   string `json:"apiKey"`
}

func stateFilePath() string {
	dir := os.Getenv("PROGRAMDATA")
	if dir == "" {
		dir, _ = os.Getwd()
	}
	return filepath.Join(dir, "RMMAgent", "state.json")
}

func loadState() (*agentState, error) {
	b, err := os.ReadFile(stateFilePath())
	if err != nil {
		return nil, err
	}
	var s agentState
	if err := json.Unmarshal(b, &s); err != nil {
		return nil, err
	}
	return &s, nil
}

func saveState(s *agentState) error {
	path := stateFilePath()
	if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
		return err
	}
	b, err := json.MarshalIndent(s, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, b, 0600)
}

func httpJSON(method, url string, headers map[string]string, body interface{}, out interface{}) error {
	var reader io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(b)
	}

	req, err := http.NewRequest(method, url, reader)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	for k, v := range headers {
		req.Header.Set(k, v)
	}

	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	respBody, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 300 {
		return fmt.Errorf("%s %s -> %d: %s", method, url, resp.StatusCode, string(respBody))
	}
	if out != nil && len(respBody) > 0 {
		return json.Unmarshal(respBody, out)
	}
	return nil
}

func localIP() string {
	conn, err := net.Dial("udp", "8.8.8.8:80")
	if err != nil {
		return ""
	}
	defer conn.Close()
	return conn.LocalAddr().(*net.UDPAddr).IP.String()
}

// publicIP asks an external echo service. Best-effort: returns "" (not an
// error) if the machine has no outbound internet access or the service is
// unreachable, since this is a "nice to have" field, not load-bearing.
func publicIP() string {
	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Get("https://api.ipify.org")
	if err != nil {
		return ""
	}
	defer resp.Body.Close()
	b, err := io.ReadAll(resp.Body)
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(b))
}

func macAddress() string {
	ifaces, err := net.Interfaces()
	if err != nil {
		return ""
	}
	for _, iface := range ifaces {
		if iface.Flags&net.FlagUp != 0 && iface.Flags&net.FlagLoopback == 0 && len(iface.HardwareAddr) > 0 {
			return iface.HardwareAddr.String()
		}
	}
	return ""
}

// loggedInUser returns the first interactive session owner reported by the
// OS, or "" if nobody is logged in (e.g. at the Windows lock/login screen)
// or it can't be determined.
func loggedInUser() string {
	users, err := host.Users()
	if err != nil || len(users) == 0 {
		return ""
	}
	return users[0].User
}

// windowsUpdateServiceStatus reports whether the Windows Update service
// itself is running, as a lightweight proxy for update health. This is NOT
// the same as full patch-compliance reporting (which would require the
// Windows Update Agent COM API) - documented as such in agent/README.md.
func windowsUpdateServiceStatus() string {
	if runtime.GOOS != "windows" {
		return ""
	}
	out, err := exec.Command("sc", "query", "wuauserv").CombinedOutput()
	if err != nil {
		return "unknown"
	}
	text := string(out)
	switch {
	case strings.Contains(text, "RUNNING"):
		return "service running"
	case strings.Contains(text, "STOPPED"):
		return "service stopped"
	default:
		return "unknown"
	}
}

func systemDrivePath() string {
	if runtime.GOOS == "windows" {
		return "C:\\"
	}
	return "/"
}

func register() (*agentState, error) {
	hostname, _ := os.Hostname()

	req := map[string]string{
		"installToken": installToken(),
		"hostname":     hostname,
		"os":           runtime.GOOS,
		"osVersion":    osVersionString(),
		"macAddress":   macAddress(),
	}

	var resp struct {
		DeviceID string `json:"deviceId"`
		APIKey   string `json:"apiKey"`
	}

	if err := httpJSON("POST", backendURL()+"/agent/register", nil, req, &resp); err != nil {
		return nil, err
	}

	state := &agentState{DeviceID: resp.DeviceID, APIKey: resp.APIKey}
	if err := saveState(state); err != nil {
		return nil, err
	}
	return state, nil
}

func osVersionString() string {
	info, err := host.Info()
	if err != nil {
		return ""
	}
	return info.PlatformVersion
}

func sendHeartbeat(state *agentState) error {
	var cpuModel string
	if infos, err := cpu.Info(); err == nil && len(infos) > 0 {
		cpuModel = infos[0].ModelName
	}

	var cpuUsagePct float64
	if pcts, err := cpu.Percent(time.Second, false); err == nil && len(pcts) > 0 {
		cpuUsagePct = pcts[0]
	}

	var ramMb int
	var ramUsagePct float64
	if vm, err := mem.VirtualMemory(); err == nil {
		ramMb = int(vm.Total / 1024 / 1024)
		ramUsagePct = vm.UsedPercent
	}

	var diskTotalGb float64
	var diskUsagePct float64
	if du, err := disk.Usage(systemDrivePath()); err == nil {
		diskTotalGb = float64(du.Total) / 1024 / 1024 / 1024
		diskUsagePct = du.UsedPercent
	}

	var uptimeSeconds uint64
	if info, err := host.Info(); err == nil {
		uptimeSeconds = info.Uptime
	}

	body := map[string]interface{}{
		"loggedInUser":        loggedInUser(),
		"cpu":                 cpuModel,
		"cpuUsagePct":         cpuUsagePct,
		"ramTotalMb":          ramMb,
		"ramUsagePct":         ramUsagePct,
		"diskTotalGb":         diskTotalGb,
		"diskUsagePct":        diskUsagePct,
		"localIp":             localIP(),
		"publicIp":            publicIP(),
		"uptimeSeconds":       uptimeSeconds,
		"windowsUpdateStatus": windowsUpdateServiceStatus(),
		"agentVersion":        AgentVersion,
		"screenConnectSessionId": mustHostname(),
	}

	headers := map[string]string{"X-Api-Key": state.APIKey}
	return httpJSON("POST", backendURL()+"/agent/heartbeat", headers, body, nil)
}

func mustHostname() string {
	h, _ := os.Hostname()
	return h
}

type pendingCommand struct {
	ID     string `json:"id"`
	Shell  string `json:"shell"`
	Script string `json:"script"`
}

func pollAndRunCommand(state *agentState) error {
	headers := map[string]string{"X-Api-Key": state.APIKey}

	var cmd *pendingCommand
	if err := httpJSON("GET", backendURL()+"/agent/commands/next", headers, nil, &cmd); err != nil {
		return err
	}
	if cmd == nil || cmd.ID == "" {
		return nil
	}

	output, exitCode := executeShell(cmd.Shell, cmd.Script)

	result := map[string]interface{}{"output": output, "exitCode": exitCode}
	return httpJSON("POST", backendURL()+"/agent/commands/"+cmd.ID+"/result", headers, result, nil)
}

func executeShell(shell, script string) (string, int) {
	var execCmd *exec.Cmd

	switch strings.ToUpper(shell) {
	case "POWERSHELL":
		execCmd = exec.Command("powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script)
	default:
		execCmd = exec.Command("cmd.exe", "/C", script)
	}

	var out bytes.Buffer
	execCmd.Stdout = &out
	execCmd.Stderr = &out

	done := make(chan error, 1)
	if err := execCmd.Start(); err != nil {
		return err.Error(), 1
	}
	go func() { done <- execCmd.Wait() }()

	select {
	case err := <-done:
		if err == nil {
			return out.String(), 0
		}
		if exitErr, ok := err.(*exec.ExitError); ok {
			return out.String(), exitErr.ExitCode()
		}
		return out.String() + "\n" + err.Error(), 1
	case <-time.After(10 * time.Minute):
		_ = execCmd.Process.Kill()
		return out.String() + "\n[agent] command timed out after 10 minutes", 1
	}
}

func runAgentLoop(stop <-chan struct{}) {
	state, err := loadState()
	if err != nil {
		log.Println("no existing registration found, registering...")
		state = registerWithRetry(stop)
		if state == nil {
			return // stop signal fired while still waiting to register
		}
		log.Println("registered successfully, device ID:", state.DeviceID)
	}

	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	runOnce := func() {
		if err := sendHeartbeat(state); err != nil {
			log.Println("heartbeat error:", err)
			return
		}
		if err := pollAndRunCommand(state); err != nil {
			log.Println("command poll error:", err)
		}
	}

	runOnce()
	for {
		select {
		case <-ticker.C:
			runOnce()
		case <-stop:
			return
		}
	}
}

// registerWithRetry keeps trying to register until it succeeds or the
// service is told to stop. This is what lets the installer run at any time,
// on any machine, regardless of whether the backend happens to be up yet -
// it just waits, patiently, and registers the moment it becomes reachable.
// (Previously this gave up and crashed the whole service on the first
// failure, which meant "install before the backend is running" silently
// never worked - fixed here.)
func registerWithRetry(stop <-chan struct{}) *agentState {
	delay := 15 * time.Second
	const maxDelay = 5 * time.Minute

	for {
		state, err := register()
		if err == nil {
			return state
		}
		log.Printf("registration failed (%v) - retrying in %v", err, delay)

		select {
		case <-time.After(delay):
			if delay < maxDelay {
				delay *= 2
				if delay > maxDelay {
					delay = maxDelay
				}
			}
		case <-stop:
			return nil
		}
	}
}

func main() {
	RunService(runAgentLoop)
}
