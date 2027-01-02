package sessionbroker

import "strings"

// parseIORegConsoleLock reads the console user's lock state from
// `ioreg -n Root -d1` output. The IOConsoleUsers entry of the session on the
// console carries CGSSessionScreenIsLocked only while its screen is locked.
// known=false when the output has no console session to speak about.
func parseIORegConsoleLock(out string) (locked, known bool) {
	_, list, found := strings.Cut(out, `"IOConsoleUsers" = (`)
	if !found {
		return false, false
	}
	list, _, _ = strings.Cut(list, "\n")
	// One {...} dictionary per signed-in user.
	for entry := range strings.SplitSeq(list, "}") {
		if !strings.Contains(entry, `"kCGSSessionOnConsoleKey"=Yes`) {
			continue
		}
		return strings.Contains(entry, `"CGSSessionScreenIsLocked"=Yes`), true
	}
	return false, false
}
