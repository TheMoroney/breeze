//go:build !windows

package userhelper

import "time"

// inputIdle is only needed on Windows, where the service cannot always read a
// console session's last input itself.
func inputIdle() (time.Duration, bool) { return 0, false }
