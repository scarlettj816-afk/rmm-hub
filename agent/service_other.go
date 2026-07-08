//go:build !windows

package main

// RunService runs loop() directly. On Windows this instead registers with
// the Service Control Manager (see service_windows.go); this build-tagged
// stub exists purely so the agent can be built and smoke-tested on a
// developer's Mac/Linux machine without pulling in Windows-only APIs.
func RunService(loop func(stop <-chan struct{})) {
	stop := make(chan struct{})
	loop(stop)
}
