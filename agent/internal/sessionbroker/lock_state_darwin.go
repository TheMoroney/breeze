//go:build darwin

package sessionbroker

import (
	"context"

	"github.com/breeze-rmm/agent/internal/procspawn"
)

// consoleScreenLocked asks the I/O registry whether the console user's screen
// is locked. The root daemon cannot use the CGSession API for this.
func consoleScreenLocked() (locked, known bool) {
	ctx, cancel := context.WithTimeout(context.Background(), detectorCommandTimeout)
	defer cancel()
	out, err := procspawn.CommandContext(ctx, "/usr/sbin/ioreg", "-n", "Root", "-d1", "-w0").Output()
	if err != nil {
		return false, false
	}
	return parseIORegConsoleLock(string(out))
}
