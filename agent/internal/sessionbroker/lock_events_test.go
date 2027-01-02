package sessionbroker

import "testing"

func TestLockEvents(t *testing.T) {
	locked := DetectedSession{Session: "1", Username: "a", Display: "windows", Locked: true, LockKnown: true}
	unlocked := DetectedSession{Session: "1", Username: "a", Display: "windows", LockKnown: true}
	unread := DetectedSession{Session: "1", Username: "a", Display: "windows"}
	logindLocked := DetectedSession{Session: "1", Username: "a", Display: "x11", Locked: true, LockKnown: true}
	logindSilent := DetectedSession{Session: "1", Username: "a", Display: "x11"}
	logindUnread := DetectedSession{Session: "1", Username: "a", PropertiesUnknown: true}

	for _, tc := range []struct {
		name          string
		before, after DetectedSession
		want          SessionEventType
	}{
		{"lock", unlocked, locked, SessionLock},
		{"unlock", locked, unlocked, SessionUnlock},
		{"still locked", locked, locked, ""},
		{"windows read failed", locked, unread, ""},
		{"logind stops asserting", logindLocked, logindSilent, SessionUnlock},
		{"logind read failed", logindLocked, logindUnread, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := lockEvents(map[string]DetectedSession{"1": tc.before}, map[string]DetectedSession{"1": tc.after})
			if tc.want == "" {
				if len(got) != 0 {
					t.Fatalf("got %+v, want none", got)
				}
				return
			}
			if len(got) != 1 || got[0].Type != tc.want {
				t.Fatalf("got %+v, want one %s", got, tc.want)
			}
		})
	}
}
