package sessionbroker

// lockEvents compares two polls of the session list and returns the lock and
// unlock transitions of the sessions present in both.
//
// Windows reads both states from the WTS flags, so an unlock needs a known
// "unlocked". logind only ever asserts "locked" (LockedHint=yes), so there a
// lock that stops being asserted is the unlock, unless the properties could
// not be read at all.
func lockEvents(previous, current map[string]DetectedSession) []SessionEvent {
	var events []SessionEvent
	for id, now := range current {
		before, ok := previous[id]
		if !ok {
			continue
		}
		wasLocked := before.LockKnown && before.Locked
		isLocked := now.LockKnown && now.Locked

		var eventType SessionEventType
		switch {
		case isLocked && !wasLocked:
			eventType = SessionLock
		case wasLocked && !isLocked && (now.LockKnown || (now.Display != "windows" && !now.PropertiesUnknown)):
			eventType = SessionUnlock
		default:
			continue
		}
		events = append(events, SessionEvent{
			Type:     eventType,
			UID:      now.UID,
			Username: now.Username,
			Session:  now.Session,
			IsRemote: now.IsRemote,
			Display:  now.Display,
		})
	}
	return events
}
