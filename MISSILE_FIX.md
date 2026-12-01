# Missile Homing Fix

## What Changed

### 1. Lock Cone Angle (Line 641)
**Before**: `Math.PI / 3` (60 degrees) - TOO STRICT
**After**: `Math.PI / 2` (90 degrees) - LENIENT, easier to lock

This allows missiles to lock on enemies at wider angles, not just straight ahead.

### 2. Debug Console Logging
Added 3 debug messages to help diagnose issues:

**When firing**:
```javascript
console.log(`🚀 Missile fired | Locked: ${locked ? 'YES' : 'NO'} | Enemies nearby: ${count}`);
```

**When hitting**:
```javascript
console.log(`💥 Missile HIT enemy ${id}`);
```

**When fired without lock**:
```javascript
console.log(`⚠️ Missile fired WITHOUT lock`);
```

---

## How to Test

### 1. Open DevTools
Press `F12` and go to **Console** tab

### 2. Fire a Missile Near Enemy
You should see:
```
🚀 Missile fired | Locked: YES (0) | Enemies nearby: 1
```

If you see `Locked: NO`, one of these is true:
- Enemy is > 1500 units away (increase `ENGAGEMENT_RANGE` on line 592)
- Enemy is at wrong angle (now fixed with 90° cone)
- Enemy is not `isActive`

### 3. Watch Missile Turn
Missile should curve toward enemy if locked.

### 4. See Hit Confirmation
When it hits, console shows:
```
💥 Missile HIT enemy 0
```

---

## If Missiles Still Go Straight

### Check 1: Are there enemies nearby?
- Console should show: `Enemies nearby: 1` (or more)
- If `0`: Move closer (within 1500 units)

### Check 2: Is missile locked?
- Console should show: `Locked: YES`
- If `NO`: Aim more directly at enemy (90° cone is wide enough now)

### Check 3: Is homing code running?
- Monitor missile position to see if it curves
- Should see enemy health decrease when missile is tracking
- Should eventually see `💥 Missile HIT enemy`

---

## Tunable Parameters

If you want to adjust missile behavior:

| Parameter | Line | Default | Effect |
|-----------|------|---------|--------|
| Engagement Range | 592 | 1500 | How far to detect enemies |
| Lock Cone Angle | 641 | 90° | How wide the lock cone is |
| Turn Speed | 1042 | 3 | How fast missile turns |
| Hit Radius | 1030 | 80 | How close to hit |

**Example: If missile turns too slowly**
Change line 1042:
```javascript
const turnSpeed = 3;  // → 5 for faster turns
```

---

## Expected Results

After this fix:
- ✅ Missiles lock more easily (90° cone)
- ✅ Console shows lock status
- ✅ Can see if homing is working
- ✅ Easier to debug why missiles go straight

If missiles still go straight:
1. Check console logs
2. Increase `turnSpeed` or `ENGAGEMENT_RANGE`
3. Verify enemies are `isActive`

