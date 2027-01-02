package heartbeat

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/breeze-rmm/agent/internal/ipc"
)

func TestParseIdleReply(t *testing.T) {
	reply := func(status, result string) *ipc.Envelope {
		payload, err := json.Marshal(ipc.IPCCommandResult{CommandID: "x", Status: status, Result: json.RawMessage(result)})
		if err != nil {
			t.Fatal(err)
		}
		return &ipc.Envelope{Payload: payload}
	}
	if idle, ok := parseIdleReply(reply("completed", `{"idleMillis":90000}`)); !ok || idle != 90*time.Second {
		t.Fatalf("got (%v, %v), want 90s", idle, ok)
	}
	for name, env := range map[string]*ipc.Envelope{
		"nil":          nil,
		"older helper": reply("failed", `null`),
		"negative":     reply("completed", `{"idleMillis":-1}`),
		"garbage":      reply("completed", `"x"`),
	} {
		if _, ok := parseIdleReply(env); ok {
			t.Fatalf("%s: want unknown", name)
		}
	}
}
