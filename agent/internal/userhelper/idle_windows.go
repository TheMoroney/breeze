//go:build windows

package userhelper

import (
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	modUser32Idle        = windows.NewLazySystemDLL("user32.dll")
	modKernel32Idle      = windows.NewLazySystemDLL("kernel32.dll")
	procGetLastInputInfo = modUser32Idle.NewProc("GetLastInputInfo")
	procGetTickCount     = modKernel32Idle.NewProc("GetTickCount")
)

type lastInputInfo struct {
	size uint32
	time uint32 // tick count of the last input
}

// inputIdle is how long this process's own session has gone without keyboard
// or mouse input.
func inputIdle() (time.Duration, bool) {
	info := lastInputInfo{size: uint32(unsafe.Sizeof(lastInputInfo{}))}
	if r, _, _ := procGetLastInputInfo.Call(uintptr(unsafe.Pointer(&info))); r == 0 || info.time == 0 {
		return 0, false
	}
	now, _, _ := procGetTickCount.Call()
	// Unsigned subtraction stays right when the tick count wraps.
	return time.Duration(uint32(now)-info.time) * time.Millisecond, true
}
