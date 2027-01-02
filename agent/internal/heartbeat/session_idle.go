package heartbeat

import (
	"encoding/json"
	"fmt"
	"sync/atomic"
	"time"

	"github.com/breeze-rmm/agent/internal/ipc"
)

const idleQueryTimeout = 3 * time.Second

var idleQuerySeq atomic.Uint64

// probeSessionIdle asks the helper inside a Windows session for its input idle
// time. No helper, an older helper or a failed reply all read as unknown.
func (h *Heartbeat) probeSessionIdle(winSessionID string) (time.Duration, bool) {
	if h.sessionBroker == nil {
		return 0, false
	}
	helper := h.sessionBroker.SessionWithScopeInWinSession("run_as_user", winSessionID)
	if helper == nil {
		helper = h.sessionBroker.SessionWithScopeInWinSession("desktop", winSessionID)
	}
	if helper == nil {
		return 0, false
	}
	id := fmt.Sprintf("idle-%s-%d", winSessionID, idleQuerySeq.Add(1))
	resp, err := h.sessionBroker.SendCommandAndWait(helper, id, ipc.TypeCommand,
		ipc.IPCCommand{CommandID: id, Type: ipc.CommandIdleQuery}, idleQueryTimeout)
	if err != nil {
		log.Debug("session idle query failed", "winSessionId", winSessionID, "error", err.Error())
		return 0, false
	}
	return parseIdleReply(resp)
}

func parseIdleReply(resp *ipc.Envelope) (time.Duration, bool) {
	if resp == nil || resp.Error != "" {
		return 0, false
	}
	var result ipc.IPCCommandResult
	if err := json.Unmarshal(resp.Payload, &result); err != nil || result.Status != "completed" {
		return 0, false
	}
	var idle ipc.IdleQueryResult
	if err := json.Unmarshal(result.Result, &idle); err != nil || idle.IdleMillis < 0 {
		return 0, false
	}
	return time.Duration(idle.IdleMillis) * time.Millisecond, true
}
