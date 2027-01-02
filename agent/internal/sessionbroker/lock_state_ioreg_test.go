package sessionbroker

import "testing"

func TestParseIORegConsoleLock(t *testing.T) {
	const prefix = "  | {\n  |   \"IOKitBuildVersion\" = \"x\"\n  |   \"IOConsoleUsers\" = ("
	onConsole := `{"kCGSSessionOnConsoleKey"=Yes,"kCGSSessionUserNameKey"="a"}`
	onConsoleLocked := `{"CGSSessionScreenIsLocked"=Yes,"kCGSSessionOnConsoleKey"=Yes}`
	backgroundLocked := `{"CGSSessionScreenIsLocked"=Yes,"kCGSSessionOnConsoleKey"=No}`

	for _, tc := range []struct {
		name, out     string
		locked, known bool
	}{
		{"unlocked", prefix + onConsole + ")\n", false, true},
		{"locked", prefix + onConsoleLocked + ")\n", true, true},
		{"another user's lock is ignored", prefix + backgroundLocked + "," + onConsole + ")\n", false, true},
		{"nobody on console", prefix + backgroundLocked + ")\n", false, false},
		{"no key", "nothing here", false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			locked, known := parseIORegConsoleLock(tc.out)
			if locked != tc.locked || known != tc.known {
				t.Fatalf("got (%v, %v), want (%v, %v)", locked, known, tc.locked, tc.known)
			}
		})
	}
}
