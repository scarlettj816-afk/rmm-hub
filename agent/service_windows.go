//go:build windows

package main

import (
	"log"
	"os"

	"golang.org/x/sys/windows/svc"
)

const serviceName = "RMMAgent"

type winService struct {
	loop func(stop <-chan struct{})
}

func (s *winService) Execute(args []string, r <-chan svc.ChangeRequest, changes chan<- svc.Status) (bool, uint32) {
	changes <- svc.Status{State: svc.StartPending}
	stop := make(chan struct{})
	go s.loop(stop)

	changes <- svc.Status{State: svc.Running, Accepts: svc.AcceptStop | svc.AcceptShutdown}

	for req := range r {
		switch req.Cmd {
		case svc.Stop, svc.Shutdown:
			close(stop)
			changes <- svc.Status{State: svc.StopPending}
			return false, 0
		}
	}
	return false, 0
}

// RunService runs loop() under the Windows Service Control Manager when
// launched as a service, or directly in the foreground when run from an
// interactive console (useful for `agent.exe -debug` during troubleshooting).
func RunService(loop func(stop <-chan struct{})) {
	isService, err := svc.IsWindowsService()
	if err != nil {
		log.Fatal(err)
	}

	if !isService {
		log.Println("running in console mode (not installed as a service)")
		stop := make(chan struct{})
		loop(stop)
		return
	}

	if err := svc.Run(serviceName, &winService{loop: loop}); err != nil {
		log.Fatalf("service failed: %v", err)
		os.Exit(1)
	}
}
