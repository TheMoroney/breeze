package userhelper

import (
	"encoding/json"
	"time"

	"github.com/breeze-rmm/agent/internal/ipc"
)

func idleQueryResult(commandID string, read func() (time.Duration, bool)) ipc.IPCCommandResult {
	failed := ipc.IPCCommandResult{CommandID: commandID, Status: "failed", Error: "input idle time is not available"}
	idle, ok := read()
	if !ok {
		return failed
	}
	result, err := json.Marshal(ipc.IdleQueryResult{IdleMillis: idle.Milliseconds()})
	if err != nil {
		return failed
	}
	return ipc.IPCCommandResult{CommandID: commandID, Status: "completed", Result: result}
}
