# Missile Homing Diagnostics

## Problem
Missiles are flying straight instead of homing towards enemies.

## Root Cause Analysis

The issue could be one of three things:

### 1. **Enemies not being detected (culling)**
If `culledEnemies.length` is 0, then no missiles will lock.
- **Check**: Look at console for `🚀 Missile fired | Locked: NO | Enemies nearby: 0`
- **Fix**: Enemies are beyond 1500 unit range
- **Solution**: Move closer to enemies or increase `ENGAGEMENT_RANGE` (line 592)

### 2. **Lock cone angle too narrow**
60-degree cone was too strict. Changed to **90 degrees** for easier locking.
- **Check**: Console shows `Locked: NO` even with enemies nearby
- **Fix**: Enemy was outside the cone angle
- **Solution**: Already increased to 90 degrees

### 3. **Homing logic not triggering**
If missile has `lockedTarget` but isn't turning.
- **Check**: Look for `⚠️ Missile fired WITHOUT lock` in console
- **Fix**: Either no lock was set, or enemy became inactive
- **Solution**: Check if enemy is `isActive` before firing

---

## How to Debug

### Step 1: Open DevTools Console
```
F12 → Console tab
```

### Step 2: Fire a missile near an enemy
Check the console output. You should see ONE of these messages:

#### ✅ **Good - Locked:**
```
🚀 Missile fired | Locked: YES (0) | Enemies nearby: 1
```
This means missile SHOULD home. If still flying straight, homing logic has a bug.

#### ❌ **Bad - No enemies nearby:**
```
🚀 Missile fired | Locked: NO | Enemies nearby: 0
```
This means no enemies were in the 1500-unit engagement range.
**Fix**: Move closer to enemies (within 1500 units)

#### ❌ **Bad - Enemy not in cone:**
```
🚀 Missile fired | Locked: NO | Enemies nearby: 1
```
This means enemy was too far to the side (outside 90-degree cone).
**Fix**: Aim more directly at enemy before firing

### Step 3: If locked but still flies straight
Check for hit confirmation. You should see:
```
💥 Missile HIT enemy 0
```
If you see this, missile is working! It just needs time to turn toward target.

If you DON'T see this, missile isn't tracking. Check:
- Is enemy still active? (`isActive` property)
- Did enemy move far away suddenly?
- Is `distToTarget` stuck above 10?

---

## Parameters You Can Tweak

### Engagement Range (Line 592)
```javascript
const ENGAGEMENT_RANGE = 1500; // Units
```
**Increase if**: Enemies are far away and you want to lock them from far
**Decrease if**: Too many distant enemies are being processed
**Recommended range**: 1000-2500

### Lock Cone Angle (Line 641)
```javascript
const lockConeAngle = Math.PI / 2; // 90 degrees (already adjusted)
```
- `Math.PI / 6` = 30 degrees (very strict)
- `Math.PI / 4` = 45 degrees (moderate)
- `Math.PI / 3` = 60 degrees (original, too strict)
- `Math.PI / 2` = 90 degrees (current, lenient)
- `Math.PI` = 180 degrees (backwards allowed)

### Missile Turn Speed (Line 1042)
```javascript
const turnSpeed = 3; // How quickly missile turns
```
**Increase if**: Missile turns too slowly (sluggish)
**Decrease if**: Missile overshoots target
**Recommended range**: 1-5

### Missile Hit Radius (Line 1030)
```javascript
if (distToTarget < 80) { // Hit detection
```
**Increase if**: Missiles miss even when close
**Decrease if**: Missiles explode too far away
**Recommended range**: 50-150

---

## Expected Behavior

### Correct Homing Sequence
1. **Fire missile** → Console: `🚀 Missile fired | Locked: YES (0)`
2. **Missile banks towards enemy** → Visual: missile curves in-flight
3. **Missile closes distance** → Target gets brighter/larger
4. **Missile hits** → Console: `💥 Missile HIT enemy 0`

### If Flying Straight
1. **Fire missile** → Console: Shows `Locked: NO`
2. **Missile goes straight** → Never turns
3. **Visual**: missile doesn't curve
4. **Cause**: Either no lock, or enemy too far/inactive

---

## Quick Tests

### Test 1: Basic Lock (5 seconds)
1. Spawn near an enemy (within 1500 units)
2. Aim directly at enemy
3. Fire missile
4. **Expected**: Console shows `Locked: YES`
5. **Expected**: Missile curves toward enemy

### Test 2: Side Angle Lock (10 seconds)
1. Position 90 degrees to the side of enemy
2. Fire missile
3. **Expected**: Console shows `Locked: YES` (90-degree cone)
4. **Expected**: Missile curves hard to turn

### Test 3: Distance Lock (20 seconds)
1. Position 1200 units away (just under 1500 limit)
2. Fire missile
3. **Expected**: Console shows `Locked: YES | Enemies nearby: 1`
4. **Expected**: Long chase sequence

### Test 4: Out of Range (5 seconds)
1. Move 1600+ units away
2. Fire missile
3. **Expected**: Console shows `Enemies nearby: 0`
4. **Expected**: Missile flies straight

---

## Common Issues & Fixes

| Symptom | Cause | Fix |
|---------|-------|-----|
| Missile fires NO LOCK | Enemy beyond 1500 units | Move closer or increase `ENGAGEMENT_RANGE` |
| Missile at side angle, NO LOCK | Outside 90° cone | Aim more directly at enemy |
| Missile locks but flies straight | Homing code broken | Check `life.current < 0.1` log |
| Missile locks, curves, but misses | Turn speed too slow | Increase `turnSpeed` from 3 to 4-5 |
| Missile overshoots | Turn speed too high | Decrease `turnSpeed` to 2-3 |
| Missile never hits | Hit radius too small | Increase from 80 to 100-150 |

---

## Performance Note

These changes made missiles LOCK more easily (90° cone instead of 60°), which might create more homing calculations. But since we're using enemy culling, it should still be fast.

If you notice FPS drop when firing:
1. Check `Enemies nearby:` count in console
2. If > 5, increase engagement range or reduce enemy count
3. Or decrease missile turn speed to reduce per-frame calculations

---

## Log Message Reference

| Message | Meaning | Action |
|---------|---------|--------|
| `🚀 Missile fired \| Locked: YES (0)` | Locked on enemy 0 | Missile should home |
| `🚀 Missile fired \| Locked: NO` | No lock acquired | Check engagement range |
| `⚠️ Missile fired WITHOUT lock` | No target set | Normal if not locked |
| `💥 Missile HIT enemy 0` | Direct hit on enemy 0 | Works correctly |

