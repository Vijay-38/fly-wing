import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF, Environment, Html, PerspectiveCamera } from "@react-three/drei";
import { Physics, RigidBody, CapsuleCollider, CuboidCollider, useRapier } from "@react-three/rapier";
import * as THREE from "three";
import "./App.css";

/* ================= COLLISION QUEUE PROCESSOR ================= */
// Processes collision events AFTER physics step to avoid WASM aliasing
function CollisionQueueProcessor({ queueRef, gameOverRef, onGameOver }) {
  useFrame(() => {
    const queue = queueRef.current;
    if (queue.length > 0 && !gameOverRef.current) {
      // Process all queued events
      const events = queue.splice(0, queue.length);
      for (const event of events) {
        gameOverRef.current = true;
        onGameOver(event.pos);
      }
    }
  });
  return null;
}

/* ================= DRAGGABLE COMPONENT WRAPPER ================= */
function DraggableComponent({ id, position, onPositionChange, editMode, color = "#00aaff", children, size = {}, onSizeChange = () => {}, isSelected, onSelect }) {
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const posStart = useRef({ x: 0, y: 0 });
  const containerRef = useRef(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const handlePointerDown = (e) => {
      if (!editMode) return;
      
      onSelect(id);
      
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      
      setIsDragging(true);
      dragStart.current = { x: clientX, y: clientY };
      posStart.current = { ...position };
    };

    const handlePointerMove = (moveEvent) => {
      if (!isDragging) return;
      
      const clientX = moveEvent.touches ? moveEvent.touches[0].clientX : moveEvent.clientX;
      const clientY = moveEvent.touches ? moveEvent.touches[0].clientY : moveEvent.clientY;
      
      const deltaX = ((clientX - dragStart.current.x) / window.innerWidth) * 100;
      const deltaY = ((clientY - dragStart.current.y) / window.innerHeight) * 100;
      const newX = Math.max(-20, Math.min(120, posStart.current.x + deltaX));
      const newY = Math.max(-20, Math.min(120, posStart.current.y + deltaY));
      onPositionChange(id, { x: newX, y: newY });
    };

    const handlePointerUp = () => {
      setIsDragging(false);
    };

    element.addEventListener('pointerdown', handlePointerDown, { passive: false });
    element.addEventListener('touchstart', handlePointerDown, { passive: false });
    
    return () => {
      element.removeEventListener('pointerdown', handlePointerDown);
      element.removeEventListener('touchstart', handlePointerDown);
    };
  }, [editMode, id, position, onSelect]);

  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (moveEvent) => {
      const clientX = moveEvent.touches ? moveEvent.touches[0].clientX : moveEvent.clientX;
      const clientY = moveEvent.touches ? moveEvent.touches[0].clientY : moveEvent.clientY;
      
      const deltaX = ((clientX - dragStart.current.x) / window.innerWidth) * 100;
      const deltaY = ((clientY - dragStart.current.y) / window.innerHeight) * 100;
      const newX = Math.max(-20, Math.min(120, posStart.current.x + deltaX));
      const newY = Math.max(-20, Math.min(120, posStart.current.y + deltaY));
      onPositionChange(id, { x: newX, y: newY });
    };

    const handlePointerUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('touchmove', handlePointerMove, { passive: false });
    window.addEventListener('touchend', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('touchmove', handlePointerMove);
      window.removeEventListener('touchend', handlePointerUp);
    };
  }, [isDragging, id, onPositionChange]);

  const currentScale = size.scale || 100;

  return (
    <div
      ref={containerRef}
      style={{
        position: "fixed",
        left: `${position.x}%`,
        top: `${position.y}%`,
        transform: `translate(-50%, -50%) scale(${currentScale / 100})`,
        cursor: editMode ? (isDragging ? "grabbing" : "grab") : "default",
        zIndex: isDragging ? 10020 : 9998,
        pointerEvents: "auto",
        touchAction: "none",
        WebkitTouchCallout: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        outline: editMode && isSelected ? "3px solid #00ff88" : "none",
        outlineOffset: "2px",
      }}
    >
      {children}
    </div>
  );
}

/* ================= TUNING GAUGE ================== */
function TuningGauge({ value, min, max, label, color, onChange, disabled = false }) {
  const percent = (value - min) / (max - min);
  const angle = -180 + (percent * 180);
  const gaugeRef = useRef(null);
  const activePointerRef = useRef(null); // Multi-touch support
  
  const handlePointerDown = (e) => {
    activePointerRef.current = e.pointerId;
    const updateValue = (clientX) => {
      if (!gaugeRef.current) return;
      const rect = gaugeRef.current.getBoundingClientRect();
      const x = clientX - rect.left;
      const newPercent = Math.max(0, Math.min(1, x / rect.width));
      const newValue = min + newPercent * (max - min);
      onChange(newValue);
    };
    updateValue(e.clientX);
    
    const onMove = (moveEvent) => {
      if (activePointerRef.current !== moveEvent.pointerId) return;
      updateValue(moveEvent.clientX);
    };
    const onUp = (upEvent) => {
      if (activePointerRef.current !== upEvent.pointerId) return;
      activePointerRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
  };
  
  return (
    <div ref={gaugeRef} style={{ textAlign: "center", margin: "0 15px", cursor: disabled ? "not-allowed" : "pointer", touchAction: "none", WebkitTouchCallout: "none", userSelect: "none", opacity: disabled ? 0.5 : 1 }} onPointerDown={disabled ? undefined : handlePointerDown}>
      <svg width="70" height="45" viewBox="0 0 70 45">
        {/* Background arc */}
        <path d="M 8 40 A 30 30 0 0 1 62 40" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="5" strokeLinecap="round" />
        {/* Value arc */}
        <path 
          d="M 8 40 A 30 30 0 0 1 62 40" 
          fill="none" 
          stroke={color} 
          strokeWidth="5" 
          strokeLinecap="round"
          strokeDasharray={`${percent * 85} 85`}
          style={{ filter: `drop-shadow(0 0 3px ${color})` }}
        />
        {/* Needle */}
        <line 
          x1="35" 
          y1="40" 
          x2={35 + 20 * Math.cos((angle * Math.PI) / 180)} 
          y2={40 + 20 * Math.sin((angle * Math.PI) / 180)} 
          stroke={color} 
          strokeWidth="2" 
          strokeLinecap="round"
        />
        <circle cx="35" cy="40" r="3" fill={color} />
      </svg>
      <div style={{ color, fontSize: 10, fontFamily: "monospace", textShadow: `0 0 5px ${color}` }}>{label}</div>
      <div style={{ color: "#fff", fontSize: 11, fontFamily: "monospace", fontWeight: "bold" }}>{value.toFixed(2)}</div>
    </div>
  );
}

/* ================= SPEEDOMETER GAUGE ================== */
function SpeedometerGauge({ speed = 0 }) {
  const maxSpeed = 1800;
  const speedPercent = Math.min(speed / maxSpeed, 1);
  const angle = -180 + (speedPercent * 180);
  
  return (
    <div style={{
      position: "fixed",
      bottom: 20,
      left: "50%",
      transform: "translateX(-50%)",
      width: 200,
      height: 120,
      zIndex: 9999,
    }}>
      <svg width="200" height="120" viewBox="0 0 200 120">
        {/* Gauge background */}
        <defs>
          <linearGradient id="gaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00ff00" />
            <stop offset="50%" stopColor="#ffff00" />
            <stop offset="100%" stopColor="#ff0000" />
          </linearGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
            <feMerge>
              <feMergeNode in="coloredBlur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        
        {/* Outer ring */}
        <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="rgba(0,255,255,0.2)" strokeWidth="15" strokeLinecap="round"/>
        
        {/* Speed arc */}
        <path 
          d="M 20 100 A 80 80 0 0 1 180 100" 
          fill="none" 
          stroke="url(#gaugeGrad)" 
          strokeWidth="10" 
          strokeLinecap="round"
          strokeDasharray={`${speedPercent * 251} 251`}
          filter="url(#glow)"
        />
        
        {/* Tick marks */}
        {[0, 0.25, 0.5, 0.75, 1].map((p, i) => {
          const a = -180 + (p * 180);
          const rad = (a * Math.PI) / 180;
          const x1 = 100 + 65 * Math.cos(rad);
          const y1 = 100 + 65 * Math.sin(rad);
          const x2 = 100 + 75 * Math.cos(rad);
          const y2 = 100 + 75 * Math.sin(rad);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#00ffff" strokeWidth="2" />;
        })}
        
        {/* Speed numbers */}
        <text x="25" y="115" fill="#00ffff" fontSize="10" fontFamily="monospace">0</text>
        <text x="90" y="35" fill="#00ffff" fontSize="10" fontFamily="monospace">900</text>
        <text x="165" y="115" fill="#00ffff" fontSize="10" fontFamily="monospace">1800</text>
        
        {/* Needle */}
        <line 
          x1="100" 
          y1="100" 
          x2={100 + 55 * Math.cos((angle * Math.PI) / 180)} 
          y2={100 + 55 * Math.sin((angle * Math.PI) / 180)} 
          stroke="#ff0000" 
          strokeWidth="3" 
          strokeLinecap="round"
          filter="url(#glow)"
        />
        
        {/* Center circle */}
        <circle cx="100" cy="100" r="8" fill="#ff0000" filter="url(#glow)" />
        
        {/* Speed text */}
        <text x="100" y="85" fill="#00ffff" fontSize="24" fontFamily="monospace" textAnchor="middle" fontWeight="bold" filter="url(#glow)">
          {Math.round(speed)}
        </text>
        <text x="100" y="100" fill="#00ffff" fontSize="8" fontFamily="monospace" textAnchor="middle">KM/H</text>
      </svg>
    </div>
  );
}

/* ================= AUDIO SYSTEM ================== */
class AudioManager {
  constructor() {
    // No-op stub to disable all audio
  }
  init() {}
  createEngineSound() {}
  createWarningBeep() {}
  createMissileLaunch() {}
  createExplosion() {}
  createDamageWarning() {}
  stopEngine() {}
  cleanup() {}
}

const audioManager = new AudioManager();

/* ================= MISSILE CONFIG ================= */
const MISSILE_SPEED = 2800;
const MISSILE_LIFE = 25;

/* ================== UTILS ================== */
const damp = THREE.MathUtils.damp;

function normalizeHeight(y, min, max) {
  return THREE.MathUtils.clamp((y - min) / (max - min), 0, 1);
}

function terrainColorByHeight(t) {
  if (t < 0.0) return "#0b3d0b"; // dark green
  if (t < 0.2) return "#2e8b57"; // grass
  if (t < 0.4) return "#c2b280"; // plains
  if (t < 0.6) return "#8b4513"; // mountains
  return "#ffffff"; // snow
}

/* ================== ENEMY MANAGER ================== */
function createEnemies(map, count = 3) {
  if (!map) return [];
  const { box } = map;
  const enemies = [];

  for (let i = 0; i < count; i++) {
    enemies.push({
      id: i,
      pos: new THREE.Vector3(
        THREE.MathUtils.randFloat(box.min.x + 100, box.max.x - 100),
        300,
        THREE.MathUtils.randFloat(box.min.z + 100, box.max.z - 100)
      ),
      velocity: new THREE.Vector3(
        THREE.MathUtils.randFloat(-50, 50),
        0,
        THREE.MathUtils.randFloat(-50, 50)
      ),
      heading: Math.random() * Math.PI * 2,
      health: 2, // Requires 2 missiles
      isActive: true,
      isDamaged: false, // Track if jet is damaged/falling
      lastAttackTime: 0,
      detectionRange: 500,
      attackRange: 300,
      lastWaypointTime: 0,
      targetWaypoint: null,
    });
  }
  return enemies;
}

/* ================== ENEMY AI UPDATE ================== */
function updateEnemyAI(enemy, jetPos, terrain, dt) {
  if (!enemy.isActive) return;

  const toJet = jetPos.clone().sub(enemy.pos);
  const distToJet = toJet.length();
  const isInDetectionRange = distToJet < enemy.detectionRange;

  // Pathfinding: if player detected, chase; otherwise patrol
  if (isInDetectionRange && distToJet > 50) {
    // Chase player
    const targetDir = toJet.normalize();
    const desiredHeading = Math.atan2(targetDir.x, targetDir.z);
    
    // Smooth heading rotation
    let headingDiff = desiredHeading - enemy.heading;
    while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
    while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
    enemy.heading += headingDiff * Math.min(1, dt * 2);
    
    enemy.velocity.x = Math.cos(enemy.heading) * 80;
    enemy.velocity.z = Math.sin(enemy.heading) * 80;
  } else {
    // Patrol: random waypoints
    if (!enemy.targetWaypoint || Date.now() - enemy.lastWaypointTime > 5000) {
      const randomAngle = Math.random() * Math.PI * 2;
      enemy.targetWaypoint = enemy.pos.clone().add(
        new THREE.Vector3(Math.cos(randomAngle) * 200, 0, Math.sin(randomAngle) * 200)
      );
      enemy.lastWaypointTime = Date.now();
    }
    
    const toWaypoint = enemy.targetWaypoint.clone().sub(enemy.pos);
    if (toWaypoint.length() > 10) {
      const targetDir = toWaypoint.normalize();
      const desiredHeading = Math.atan2(targetDir.x, targetDir.z);
      
      let headingDiff = desiredHeading - enemy.heading;
      while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
      while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
      enemy.heading += headingDiff * Math.min(1, dt * 1.5);
      
      enemy.velocity.x = Math.cos(enemy.heading) * 50;
      enemy.velocity.z = Math.sin(enemy.heading) * 50;
    }
  }

  // Update position
  enemy.pos.addScaledVector(enemy.velocity, dt);

  // Keep enemy above terrain and in bounds
  if (terrain && terrain.grid && terrain.box) {
    const { grid, resolution, box } = terrain;
    const enemyX = enemy.pos.x;
    const enemyZ = enemy.pos.z;
    
    // Bounds check with bounce
    if (enemyX < box.min.x + 100 || enemyX > box.max.x - 100) {
      enemy.heading = Math.PI - enemy.heading;
      enemy.pos.x = THREE.MathUtils.clamp(enemyX, box.min.x + 100, box.max.x - 100);
    }
    if (enemyZ < box.min.z + 100 || enemyZ > box.max.z - 100) {
      enemy.heading = -enemy.heading;
      enemy.pos.z = THREE.MathUtils.clamp(enemyZ, box.min.z + 100, box.max.z - 100);
    }

    // Maintain altitude
    let maxTerrainHeight = box.min.y;
    const searchRadius = 80;
    const searchRadiusSq = searchRadius * searchRadius;
    for (let p of grid) {
      const px = THREE.MathUtils.lerp(box.min.x, box.max.x, p.x / resolution);
      const pz = THREE.MathUtils.lerp(box.min.z, box.max.z, p.z / resolution);
      const distSq = (enemyX - px) ** 2 + (enemyZ - pz) ** 2;
      if (distSq < searchRadiusSq) {
        maxTerrainHeight = Math.max(maxTerrainHeight, p.y);
      }
    }
    
    const minAltitude = maxTerrainHeight + 100;
    if (enemy.pos.y < minAltitude) {
      enemy.pos.y = minAltitude;
    }
  }

  // If damaged, descend slowly (disabled for falling damage)
  if (enemy.isDamaged) {
    enemy.pos.y -= dt * 30;
  }
}

/* ================== MAP ================== */
function Map({ onReady, onCollision }) {
  const { scene } = useGLTF("/Untitled.glb");
  const [mapData, setMapData] = useState(null);

  useEffect(() => {
    const SCALE = 0.4;

    scene.scale.setScalar(SCALE);

    scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });

    // Calculate box BEFORE centering
    const box = new THREE.Box3().setFromObject(scene);
    const center = new THREE.Vector3();
    box.getCenter(center);
    
    // Center the scene
    scene.position.sub(center);

    // Recalculate box AFTER centering (now box is relative to centered scene)
    const centeredBox = new THREE.Box3().setFromObject(scene);

    const data = { scene, box: centeredBox };
    setMapData(data);
    onReady(data);
  }, [scene, onReady]);

  return (
    <>
      {mapData && (
        <TerrainCollider scene={mapData.scene} box={mapData.box} onCollision={onCollision} />
      )}
    </>
  );
}

/* ================== TERRAIN COLLIDER ================== */
function TerrainCollider({ scene, box, onCollision }) {
  if (!scene || !box) return null;

  return (
    <RigidBody 
      type="fixed" 
      position={[scene.position.x, scene.position.y, scene.position.z]}
      colliders="trimesh"
      name="terrain"
    >
      <primitive object={scene} />
    </RigidBody>
  );
}

/* ================== TERRAIN SAMPLER ================== */
function useTerrainGrid(map, resolution = 24) {
  return useMemo(() => {
    if (!map) return null;

    const { box, scene } = map;
    const raycaster = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const grid = [];

    // Optimized: Reduced resolution from 48 to 24 (4x fewer raycasts)
    for (let x = 0; x < resolution; x++) {
      for (let z = 0; z < resolution; z++) {
        const px = THREE.MathUtils.lerp(box.min.x, box.max.x, x / resolution);
        const pz = THREE.MathUtils.lerp(box.min.z, box.max.z, z / resolution);

        raycaster.set(new THREE.Vector3(px, box.max.y + 300, pz), down);

        const hit = raycaster.intersectObjects(scene.children, true);
        const y = hit.length ? hit[0].point.y : box.min.y;

        grid.push({ x, z, y, worldX: px, worldZ: pz });
      }
    }

    return { grid, resolution, box };
  }, [map, resolution]);
}

/* ================== JET ================== */
function Jet({ onState, terrain, joystickInput, speedDelta, map, onMissile, enemies, tuning, onCollision, freeLookActive = false, visible = true }) {
  const jetRoot = useRef(); // position follows jet
  const jetYaw = useRef(); // yaw only (for independent yaw control if needed)
  const jetModel = useRef(); // full pitch/roll/yaw (visual jet)
  const camRig = useRef();
  const crashedRef = useRef(false); // Track if crash detected

  const { camera } = useThree();
  const { scene } = useGLTF("/jet2.glb");

  const keys = useRef({});
  const pitch = useRef(0);
  const yaw = useRef(0);
  const roll = useRef(0);
  const pitchVel = useRef(0);
  const yawVel = useRef(0);
  const rollVel = useRef(0);
  const freeLookPitch = useRef(0);
  const freeLookYaw = useRef(0);
  // Control tuning constants (easy to tweak)
  const PITCH_SENS = 1.6; // keyboard pitch sensitivity
  const JOYSTICK_PITCH_FACTOR = 0.6; // joystick influences pitch
  const YAW_SENS = 1.8; // keyboard yaw sensitivity
  const JOYSTICK_YAW_FACTOR = 0.7; // joystick influences yaw
  const ROLL_RATE = 3.5; // how fast the jet rolls with roll input
  const STABILIZE_PITCH = 0.6; // auto-stabilize pitch when released (default)
  const STABILIZE_ROLL = 0.8; // auto-stabilize roll when released (default)
  const DAMP_ANGULAR = 2.2; // angular damping (physics) (default)
  const MOUSE_SENS = 0.0028; // mouse look sensitivity (radians per pixel)
  const mouseActive = useRef(false);
  // prefer tuning.sensitivityRef if provided
  const sensitivityMultiplier = useRef(1);
  const tuningRefs = tuning || {};
  const stabilizePitchRefUsed = tuningRefs.stabilizePitchRef || useRef(STABILIZE_PITCH);
  const stabilizeRollRefUsed = tuningRefs.stabilizeRollRef || useRef(STABILIZE_ROLL);
  const dampAngularRefUsed = tuningRefs.dampAngularRef || useRef(DAMP_ANGULAR);
  const sensitivityRefUsed = tuningRefs.sensitivityRef || sensitivityMultiplier;
  const lastSensitivityChange = useRef(0);

  const speed = useRef(70);
  const maxSpeed = useRef(170);
  const boostSpeed = 300;
  const collisionRadius = 50;
  const minSafeAltitude = 30;
  const movementVelocity = useRef(new THREE.Vector3(0, 0, 0));
  
  // Audio tracking
  const lastStalkAlertTime = useRef(0);
  const lastDamageAlertTime = useRef(0);
  const freeLookActiveRef = useRef(freeLookActive);
  freeLookActiveRef.current = freeLookActive;

  /* ================= SETUP ================= */
  useEffect(() => {
    // Initialize jet position using Rapier API
    if (jetRoot.current) {
      jetRoot.current.setTranslation({ x: 0, y: 150, z: 0 }, true);
    }

    // attach camera to full-rotation rig so it follows pitch/yaw/roll
    if (camRig.current) {
      camRig.current.add(camera);
      camera.position.set(0, 88, 198);
      camera.rotation.set(0, 0, 0);
      camera.up.set(0, 1, 0);
      camera.near = 0.1;
      camera.far = 50000;
      camera.updateProjectionMatrix();
    }

    const down = (e) => (keys.current[e.code] = true);
    const up = (e) => (keys.current[e.code] = false);

    // Optimized: Passive event listeners for keyboard
    window.addEventListener("keydown", down, { passive: true });
    window.addEventListener("keyup", up, { passive: true });

    // Mouse look handlers (right-button + drag)
    function onPointerMove(e) {
      if (!mouseActive.current) return;
      e.preventDefault();
      // movementX/Y are in pixels; scale by sensitivity and runtime multiplier
      const mul = sensitivityRefUsed.current;
      const isFreeLook = keys.current["KeyF"] || freeLookActiveRef.current;
      
      if (isFreeLook) {
        // Free look mode - move camera only, not jet
        freeLookYaw.current += -e.movementX * MOUSE_SENS * mul;
        freeLookPitch.current += e.movementY * MOUSE_SENS * mul;
        // Clamp free look pitch
        freeLookPitch.current = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, freeLookPitch.current));
      } else {
        // Normal look - control jet orientation
        yaw.current += -e.movementX * MOUSE_SENS * mul;
        pitch.current += e.movementY * MOUSE_SENS * mul;
      }
    }

    function onPointerDown(e) {
      if (e.button === 2) {
        mouseActive.current = true;
        window.addEventListener('pointermove', onPointerMove, { passive: false });
      }
    }

    function onPointerUp(e) {
      if (e.button === 2) {
        mouseActive.current = false;
        window.removeEventListener('pointermove', onPointerMove);
      }
    }

    function onContext(e) {
      // Prevent context menu when using right-click look
      e.preventDefault();
    }

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('contextmenu', onContext);

    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('contextmenu', onContext);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [camera]);

  // Listen for mobile free look touch events
  useEffect(() => {
    const handleFreeLookMove = (e) => {
      if (freeLookActiveRef.current) {
        const mul = sensitivityRefUsed.current * 15; // Higher multiplier for touch
        freeLookYaw.current += -e.detail.dx * MOUSE_SENS * mul;
        freeLookPitch.current += e.detail.dy * MOUSE_SENS * mul;
        freeLookPitch.current = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, freeLookPitch.current));
      }
    };

    window.addEventListener('freelookmove', handleFreeLookMove);
    return () => window.removeEventListener('freelookmove', handleFreeLookMove);
  }, []);

  /* ================= SPEED DELTA ================= */
  useEffect(() => {
    // Optimized: Simplified logic
    const targetSpeed = Math.max(0, Math.min(1800, speedDelta));
    maxSpeed.current = targetSpeed || 170;
  }, [speedDelta]);

  /* ================= FRAME ================= */
  useFrame((_, dt) => {
    if (!jetRoot.current || crashedRef.current) return;

    // Cache key states to avoid repeated lookups
    const pitchInput = (keys.current["KeyW"] ? 1 : 0) - (keys.current["KeyS"] ? 1 : 0);
    const yawInput = (keys.current["KeyD"] ? 1 : 0) - (keys.current["KeyA"] ? 1 : 0);
    const boosting = keys.current["KeyV"];
    const braking = keys.current["Space"];

    const joystickX = joystickInput?.x || 0;
    const joystickY = joystickInput?.y || 0;

    // Physics-style angular integration (forces/torques -> angular velocity -> angle)
    const mul = sensitivityRefUsed.current;

    // Pitch torque: user input + joystick minus restoring torque and damping
    const pitchInputTorque = (pitchInput * PITCH_SENS * mul) + (-joystickY * JOYSTICK_PITCH_FACTOR * mul);
    // Wrap angle to [-PI, PI] so restoration takes shortest rotation path
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const wrappedPitch = wrap(pitch.current);
    const pitchRestore = -stabilizePitchRefUsed.current * wrappedPitch;
    const pitchDamping = -dampAngularRefUsed.current * pitchVel.current;
    const pitchTorque = pitchInputTorque + pitchRestore + pitchDamping;
    pitchVel.current += pitchTorque * dt;
    pitch.current += pitchVel.current * dt;

    // Yaw torque (simpler): input -> velocity -> angle with damping
    const yawInputTorque = (yawInput * YAW_SENS * mul) + (-joystickX * JOYSTICK_YAW_FACTOR * mul);
    const yawDamping = -dampAngularRefUsed.current * yawVel.current;
    const yawTorque = yawInputTorque + yawDamping;
    yawVel.current += yawTorque * dt;
    yaw.current += yawVel.current * dt;

    // Roll torque from roll keys, yaw coupling and stick
    const rollKeyInput = (keys.current["KeyQ"] ? 1 : 0) - (keys.current["KeyE"] ? 1 : 0);
    const rollFromYaw = yawInput * 0.6; // small coupling from yaw to roll
    const rollFromStick = -joystickX * 0.4; // joystick banks the jet
    const rollInput = rollKeyInput + rollFromYaw + rollFromStick;

    const rollInputTorque = rollInput * ROLL_RATE * mul;
    const wrappedRoll = wrap(roll.current);
    const rollRestore = -stabilizeRollRefUsed.current * wrappedRoll;
    const rollDamping = -dampAngularRefUsed.current * rollVel.current;
    const rollTorque = rollInputTorque + rollRestore + rollDamping;
    rollVel.current += rollTorque * dt;
    roll.current += rollVel.current * dt;

    // yaw-only group (if you still want independent yaw parent)
    if (jetYaw.current) jetYaw.current.rotation.y = yaw.current;

    // sensitivity runtime controls: '[' and ']' to decrease/increase multiplier
    if (keys.current["BracketLeft"] && Date.now() - lastSensitivityChange.current > 120) {
      sensitivityRefUsed.current = Math.max(0.2, sensitivityRefUsed.current * 0.9);
      lastSensitivityChange.current = Date.now();
    }
    if (keys.current["BracketRight"] && Date.now() - lastSensitivityChange.current > 120) {
      sensitivityRefUsed.current = Math.min(3, sensitivityRefUsed.current * 1.1);
      lastSensitivityChange.current = Date.now();
    }

    // full visual rotation
    if (jetModel.current) jetModel.current.rotation.set(-pitch.current, yaw.current, roll.current);

    // Apply free look to camera
    if (camRig.current) {
      // Smoothly return to center when not in free look mode
      const isFreeLook = keys.current["KeyF"] || freeLookActiveRef.current;
      if (!isFreeLook && !mouseActive.current) {
        freeLookPitch.current = THREE.MathUtils.damp(freeLookPitch.current, 0, 3, dt);
        freeLookYaw.current = THREE.MathUtils.damp(freeLookYaw.current, 0, 3, dt);
      }
      camRig.current.rotation.set(freeLookPitch.current, freeLookYaw.current, 0);
    }

    // speed changes with pitch
    const downwardPitch = Math.max(0, pitch.current);
    const upwardPitch = Math.max(0, -pitch.current);
    const downwardSpeedBoost = downwardPitch * 150;
    const upwardSpeedReduction = upwardPitch * 150;

    let targetSpeed = boosting ? boostSpeed : maxSpeed.current + downwardSpeedBoost - upwardSpeedReduction;
    if (braking) targetSpeed = 0;
    targetSpeed = Math.max(0, targetSpeed);

    speed.current = THREE.MathUtils.damp(speed.current, targetSpeed, braking ? 5 : (boosting ? 3 : 1.4), dt);

    // Movement: derive world-space direction from full orientation (pitch/yaw/roll)
    const euler = new THREE.Euler(-pitch.current, yaw.current, roll.current, 'XYZ');
    const quat = new THREE.Quaternion().setFromEuler(euler);

    let localInput = null;
    if (Math.abs(joystickX) > 0.01 || Math.abs(joystickY) > 0.01) {
      // Use joystick as local-space offset (x = bank, y = pitch), with forward -Z
      localInput = new THREE.Vector3(joystickX, -joystickY, -1).normalize();
    } else {
      localInput = new THREE.Vector3(0, 0, -1);
    }
    const targetDirection = localInput.applyQuaternion(quat).normalize();

    movementVelocity.current.x = THREE.MathUtils.damp(movementVelocity.current.x, targetDirection.x * speed.current, 2, dt);
    movementVelocity.current.y = THREE.MathUtils.damp(movementVelocity.current.y, targetDirection.y * speed.current, 2, dt);
    movementVelocity.current.z = THREE.MathUtils.damp(movementVelocity.current.z, targetDirection.z * speed.current, 2, dt);

    // Use Rapier physics API for movement
    if (jetRoot.current) {
      jetRoot.current.setLinvel(
        { x: movementVelocity.current.x, y: movementVelocity.current.y, z: movementVelocity.current.z },
        true
      );
      jetRoot.current.wakeUp();
    }

    /* COLLISION + BOUNDS - Optimized */
    let isOutOfBounds = false;
    if (terrain && terrain.grid && map) {
      const { grid, resolution, box } = terrain;
      const jetPos = jetRoot.current ? jetRoot.current.translation() : { x: 0, y: 0, z: 0 };
      const jetX = jetPos.x;
      const jetZ = jetPos.z;
      const jetY = jetPos.y;
      const boundaryBuffer = 100;

      // Optimized: Check bounds with early conditional
      if (jetX < box.min.x + boundaryBuffer) {
        isOutOfBounds = true;
        jetRoot.current?.setTranslation({ x: box.min.x + boundaryBuffer, y: jetY, z: jetZ }, true);
      } else if (jetX > box.max.x - boundaryBuffer) {
        isOutOfBounds = true;
        jetRoot.current?.setTranslation({ x: box.max.x - boundaryBuffer, y: jetY, z: jetZ }, true);
      }
      if (jetZ < box.min.z + boundaryBuffer) {
        isOutOfBounds = true;
        jetRoot.current?.setTranslation({ x: jetX, y: jetY, z: box.min.z + boundaryBuffer }, true);
      } else if (jetZ > box.max.z - boundaryBuffer) {
        isOutOfBounds = true;
        jetRoot.current?.setTranslation({ x: jetX, y: jetY, z: box.max.z - boundaryBuffer }, true);
      }

      // Optimized: Use squared distance to avoid sqrt
      let maxTerrainHeight = box.min.y;
      const collisionRadiusSq = collisionRadius * collisionRadius;
      for (let p of grid) {
        const px = THREE.MathUtils.lerp(box.min.x, box.max.x, p.x / resolution);
        const pz = THREE.MathUtils.lerp(box.min.z, box.max.z, p.z / resolution);
        const distSq = (jetX - px) ** 2 + (jetZ - pz) ** 2;
        if (distSq < collisionRadiusSq) {
          maxTerrainHeight = Math.max(maxTerrainHeight, p.y);
        }
      }

      if (jetY < maxTerrainHeight + minSafeAltitude) {
        // Check if crash - jet is too low (height-based crash detection as backup)
        // Only trigger after game has started (speed > 10) to avoid false positive on load
        if (speed.current > 10 && (jetY < maxTerrainHeight + 15 || jetY < 20)) {
          crashedRef.current = true;
          onCollision?.({ x: jetX, y: jetY, z: jetZ });
          return;
        }
        
        // Soft recovery - let Rapier handle collision, just ensure minimum altitude
        const safeY = maxTerrainHeight + minSafeAltitude;
        if (jetY < safeY) {
          jetRoot.current?.setTranslation({ x: jetX, y: safeY + 5, z: jetZ }, true);
        }

        // Reduce speed to simulate damage/recovery but don't fully stop
        speed.current = Math.max(20, speed.current * 0.45);

        // Damp pitch and roll toward level gradually (recover attitude)
        pitch.current = THREE.MathUtils.damp(pitch.current, 0, 1.2, dt);
        roll.current = THREE.MathUtils.damp(roll.current, 0, 1.2, dt);

        // Kill aggressive vertical velocity so we don't re-enter ground immediately
        movementVelocity.current.y = Math.max(0, movementVelocity.current.y * 0.2);
      }
    }

    // Stalk alert - Optimized: Early break
    let stalkAlert = false;
    const jetPos = jetRoot.current ? jetRoot.current.translation() : { x: 0, y: 150, z: 0 };
    const jetPosVec = new THREE.Vector3(jetPos.x, jetPos.y, jetPos.z);
    if (enemies?.length > 0) {
      for (let enemy of enemies) {
        if (!enemy.isActive) continue;
        const dist = jetPosVec.distanceTo(enemy.pos);
        if (dist < enemy.detectionRange) { 
          stalkAlert = true; 
          break; 
        }
        
        // Check for collision with enemy - 100 unit collision radius
        if (dist < 100) {
          setPlayerHealth(h => Math.max(0, h - 1));
          lastDamageAlertTime.current = Date.now();
          audioManager.createDamageWarning();
        }
      }
    }
    
    // Stalk alert warning sound - play once every 2 seconds
    if (stalkAlert && Date.now() - lastStalkAlertTime.current > 2000) {
      audioManager.createWarningBeep('detection');
      lastStalkAlertTime.current = Date.now();
    }
    
    // Engine sound based on speed
    audioManager.createEngineSound(speed.current, maxSpeed.current);

    /* MISSILE FIRING */
    if (keys.current["KeyM"]) {
      keys.current["KeyM"] = false; // consume immediately

      const jetPosClone = jetPosVec.clone();
      jetPosClone.y -= 50;
      
      // Fire missile along the jet's actual forward vector (uses full orientation)
      const fireEuler = new THREE.Euler(-pitch.current, yaw.current, roll.current, 'XYZ');
      const fireQuat = new THREE.Quaternion().setFromEuler(fireEuler);
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(fireQuat).normalize();
      
      // Auto-lock detection with distance and pitch constraints
      let lockedTarget = null;
      const lockRange = MISSILE_SPEED * MISSILE_LIFE; // Distance missiles can travel
      const lockConeAngle = Math.PI / 3; // 60 degree cone
      let closestDist = lockRange;

      if (enemies && enemies.length > 0) {
        for (let enemy of enemies) {
          if (!enemy.isActive) continue;
          
          const toEnemy = enemy.pos.clone().sub(jetPosClone);
          const dist = toEnemy.length();
          
          // Check if within missile range AND within line of sight cone
          if (dist < closestDist && dist <= lockRange) {
            const enemyDir = toEnemy.normalize();
            const angle = Math.acos(Math.min(1, Math.max(-1, dir.dot(enemyDir))));
            
            // If enemy is within cone, lock it
            if (angle < lockConeAngle) {
              lockedTarget = enemy;
              closestDist = dist;
            }
          }
        }
      }

      // Fire immediately without waiting
      audioManager.createMissileLaunch();
      onMissile({ pos: jetPosClone, dir, lockedTarget, fireTime: Date.now() });
    }

    // Get position from Rapier RigidBody (already declared above)
    onState({ pos: jetPosVec, heading: yaw.current, pitch: pitch.current, roll: roll.current, speed: speed.current, isOutOfBounds, stalkAlert, sensitivity: sensitivityRefUsed.current });
  });

  return visible ? (
    <RigidBody 
      ref={jetRoot}
      type="dynamic" 
      position={[0, 150, 0]} 
      mass={1}
      gravityScale={0}
      linearDamping={0}
      angularDamping={0}
      colliders={false}
      enabledRotations={[false, false, false]}
      lockRotations
      ccd
      name="jet"
      onCollisionEnter={(e) => {
        if (e.other.rigidBodyObject?.name === "terrain") {
          // Don't call translation() here - it causes WASM aliasing
          // Pass a signal to collision handler, position will be determined by height check
          crashedRef.current = true;
          onCollision?.({ x: 0, y: 0, z: 0 });
        }
      }}
    >
      <CapsuleCollider args={[1, 0.5]} />
      <group scale={0.5}>
        {/* Separate yaw if you want a different parent -- keep for flexibility */}
        <group ref={jetYaw} />

        {/* Full model (camera rig attached here so camera follows pitch/yaw/roll) */}
        <group ref={jetModel}>
          <group ref={camRig} />
          <primitive object={scene} />
        </group>
      </group>
    </RigidBody>
  ) : null;
}

/* ================== ENEMY UPDATER ================== */
function EnemyUpdater({ enemies, state, terrain, map }) {
  useFrame((_, dt) => {
    if (!state || enemies.length === 0) return;
    
    // Update each enemy's AI
    for (let enemy of enemies) {
      if (!enemy.isActive) continue;
      updateEnemyAI(enemy, state.pos, { grid: terrain?.grid, box: map?.box, resolution: terrain?.resolution }, dt);
    }
  });

  return null;
}
function LoadingScreen() {
  return (
    <div style={{ position: "fixed", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #001a00 0%, #003300 100%)", zIndex: 10000 }}>
      <div style={{ width: 80, height: 80, borderRadius: "50%", border: "4px solid rgba(0, 255, 136, 0.2)", borderTop: "4px solid #00ff88", animation: "spin 1s linear infinite", marginBottom: 30 }} />
      <div style={{ color: "#00ff88", fontSize: 20, fontFamily: "monospace", fontWeight: "bold", textShadow: "0 0 10px #00ff88", letterSpacing: 2, animation: "pulse 1.5s ease-in-out infinite" }}>LOADING...</div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } } @keyframes pulse { 0%, 100% { opacity: 0.6; } 50% { opacity: 1; } }`}</style>
    </div>
  );
}

/* ================== DRAGGABLE HUD ELEMENT ================== */
function DraggableHUDElement({ id, children, position, onPositionChange, editMode, color = "#00ff88", size = {}, onSizeChange = () => {}, isSelected, onSelect }) {
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const posStart = useRef({ x: 0, y: 0 });
  const containerRef = useRef(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const handlePointerDown = (e) => {
      if (!editMode) return;
      
      onSelect(id);
      
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      
      setIsDragging(true);
      dragStart.current = { x: clientX, y: clientY };
      posStart.current = { ...position };
    };

    element.addEventListener('pointerdown', handlePointerDown, { passive: false });
    element.addEventListener('touchstart', handlePointerDown, { passive: false });
    
    return () => {
      element.removeEventListener('pointerdown', handlePointerDown);
      element.removeEventListener('touchstart', handlePointerDown);
    };
  }, [editMode, id, position, onSelect]);

  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (moveEvent) => {
      const clientX = moveEvent.touches ? moveEvent.touches[0].clientX : moveEvent.clientX;
      const clientY = moveEvent.touches ? moveEvent.touches[0].clientY : moveEvent.clientY;
      
      const deltaX = ((clientX - dragStart.current.x) / window.innerWidth) * 100;
      const deltaY = ((clientY - dragStart.current.y) / window.innerHeight) * 100;
      const newX = Math.max(-20, Math.min(120, posStart.current.x + deltaX));
      const newY = Math.max(-20, Math.min(120, posStart.current.y + deltaY));
      onPositionChange(id, { x: newX, y: newY });
    };

    const handlePointerUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('touchmove', handlePointerMove, { passive: false });
    window.addEventListener('touchend', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('touchmove', handlePointerMove);
      window.removeEventListener('touchend', handlePointerUp);
    };
  }, [isDragging, id, onPositionChange]);

  const currentScale = size.scale || 100;

  return (
    <div
      ref={containerRef}
      style={{
        position: "fixed",
        left: `${position.x}%`,
        top: `${position.y}%`,
        transform: `translate(-50%, -50%) scale(${currentScale / 100})`,
        cursor: editMode ? (isDragging ? "grabbing" : "grab") : "default",
        zIndex: isDragging ? 10020 : 9998,
        pointerEvents: "auto",
        touchAction: "none",
        WebkitTouchCallout: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        outline: editMode && isSelected ? "3px solid #00ff88" : "none",
        outlineOffset: "2px",
      }}
    >
      {children}
    </div>
  );
}

/* ================== HUD ================== */
/* ================= SIZE SLIDER ================= */
function SizeSlider({ selectedElement, hudSizes, onSizeChange, onClose, elementPosition }) {
  if (!selectedElement) return null;
  
  const currentSize = hudSizes[selectedElement]?.scale || 100;
  const elementNames = {
    joystick: "Joystick",
    speedController: "Speed Controller",
    missileButton: "Missile Button",
    miniMap: "Mini Map",
    tuningGaugePitch: "Pitch Gauge",
    tuningGaugeRoll: "Roll Gauge",
    tuningGaugeDamp: "Damp Gauge",
    tuningGaugeSens: "Sensitivity Gauge",
    attitudeIndicator: "Attitude Indicator",
    speed: "Speed",
    altitude: "Altitude",
    heading: "Heading",
    health: "Health",
    missile: "Missile"
  };

  const elemY = elementPosition?.y || 50;
  const showOnTop = elemY > 60;
  
  const sliderStyle = {
    position: "fixed",
    [showOnTop ? 'top' : 'bottom']: 30,
    left: "50%",
    transform: "translateX(-50%)",
    background: "rgba(0, 0, 0, 0.95)",
    border: "2px solid #00ff88",
    borderRadius: 12,
    padding: "15px 25px",
    zIndex: 10050,
    minWidth: 280,
    maxWidth: "90vw",
    boxShadow: "0 0 30px rgba(0, 255, 136, 0.5)",
    marginTop: showOnTop ? 0 : 0,
    marginBottom: showOnTop ? 0 : 0,
  };

  return (
    <div style={sliderStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <span style={{ color: "#00ff88", fontFamily: "monospace", fontWeight: "bold", fontSize: 14 }}>
          {elementNames[selectedElement] || selectedElement}
        </span>
        <button
          onClick={onClose}
          style={{
            background: "transparent",
            border: "none",
            color: "#ff4444",
            fontSize: 20,
            cursor: "pointer",
            padding: "0 5px"
          }}
        >
          ✕
        </button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 15 }}>
        <span style={{ color: "#888", fontSize: 12, fontFamily: "monospace" }}>SIZE</span>
        <input
          type="range"
          min="30"
          max="200"
          value={currentSize}
          onChange={(e) => onSizeChange(selectedElement, { scale: parseInt(e.target.value) })}
          style={{
            flex: 1,
            height: 8,
            accentColor: "#00ff88",
            cursor: "pointer"
          }}
        />
        <span style={{ color: "#00ff88", fontFamily: "monospace", fontSize: 14, minWidth: 45, textAlign: "right" }}>
          {currentSize}%
        </span>
      </div>
    </div>
  );
}

function HUD({ state, playerHealth, lastMissileTime, preset = 'default', customPresets = [], editMode = false, hudPositions = {}, onHudPositionChange = () => {}, hudSizes = {}, onHudSizeChange = () => {}, selectedElement, onSelectElement }) {
  if (!state) return null;

  const timeSinceLaunch = Date.now() - lastMissileTime;
  const showLaunchMessage = timeSinceLaunch < 800;
  const messageOpacity = Math.max(0, 1 - (timeSinceLaunch / 800));
  const sens = state.sensitivity ? Number(state.sensitivity.toFixed(2)) : 1.00;
  const toDeg = (rad) => Math.round((rad * 180) / Math.PI);
  const wrap360 = (deg) => ((deg % 360) + 360) % 360;
  const pitchDegRaw = state && typeof state.pitch === 'number' ? toDeg(state.pitch) : 0;
  const rollDegRaw = state && typeof state.roll === 'number' ? toDeg(state.roll) : 0;
  const pitchDeg360 = wrap360(pitchDegRaw);
  const rollDeg360 = wrap360(rollDegRaw);
  const altitudeMeters = state && state.pos ? Math.round(state.pos.y) : 0;

  // Find custom preset if selected
  const customPreset = customPresets.find(p => p.name === preset);

  // Custom HUD (user-created)
  if (customPreset) {
    const color = customPreset.color || "#00ff88";
    const s = customPreset.speed || { x: 5, y: 5, size: 16 };
    const a = customPreset.altitude || { x: 85, y: 5, size: 16 };
    const h = customPreset.heading || { x: 5, y: 10, size: 12 };
    const hp = customPreset.health || { x: 5, y: 85, size: 14 };
    const att = customPreset.attitude || { x: 50, y: 50, size: 200 };
    const m = customPreset.missileMsg || { x: 50, y: 40, size: 18 };
    
    return (
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 9998 }}>
        {/* Speed */}
        {customPreset.showSpeed !== false && (
          <div style={{ position: "fixed", left: `${s.x}%`, top: `${s.y}%`, color, fontSize: s.size, fontFamily: "monospace", fontWeight: "bold", textShadow: `0 0 10px ${color}`, transform: "translate(0,0)" }}>
            SPEED: {Math.round(state.speed)} m/s
          </div>
        )}
        {/* Altitude */}
        {customPreset.showAltitude !== false && (
          <div style={{ position: "fixed", left: `${a.x}%`, top: `${a.y}%`, color, fontSize: a.size, fontFamily: "monospace", fontWeight: "bold", textShadow: `0 0 10px ${color}`, transform: "translate(0,0)" }}>
            ALT: {Math.round(state.pos.y)} m
          </div>
        )}
        {/* Heading */}
        {customPreset.showHeading !== false && (
          <div style={{ position: "fixed", left: `${h.x}%`, top: `${h.y}%`, color, fontSize: h.size, fontFamily: "monospace", textShadow: `0 0 5px ${color}`, transform: "translate(0,0)" }}>
            HDG: {Math.round((state.heading * 180) / Math.PI)}°
          </div>
        )}
        {/* Health */}
        {customPreset.showHealth !== false && (
          <div style={{ position: "fixed", left: `${hp.x}%`, top: `${hp.y}%`, color: playerHealth <= 2 ? "#ff4444" : color, fontSize: hp.size, fontFamily: "monospace", textShadow: `0 0 5px ${playerHealth <= 2 ? "#ff4444" : color}`, transform: "translate(0,0)" }}>
            HP: {"●".repeat(Math.max(0, playerHealth))}{"○".repeat(Math.max(0, 5 - playerHealth))}
          </div>
        )}
        {/* Attitude Indicator - position handled internally */}
        {customPreset.showAttitude && <AttitudeIndicator state={state} />}
        {/* Missile Message */}
        {customPreset.showMissileMsg !== false && showLaunchMessage && (
          <div style={{ position: "fixed", left: `${m.x}%`, top: `${m.y}%`, transform: "translate(-50%, -50%)", color: "#ffff00", fontSize: m.size, fontFamily: "monospace", fontWeight: "bold", textShadow: "0 0 20px #ffff00", opacity: messageOpacity }}>
            🚀 MISSILE LAUNCHED!
          </div>
        )}
      </div>
    );
  }

  // Minimal HUD
  if (preset === 'minimal') {
    return (
      <div style={{ position: "fixed", top: 20, left: 20, color: "#00ff88", fontFamily: "monospace", fontSize: 14, textShadow: "0 0 10px #00ff88", zIndex: 9998 }}>
        <div style={{ fontSize: 18, fontWeight: "bold" }}>SPD: {Math.round(state.speed)} m/s</div>
        <div style={{ fontSize: 18, fontWeight: "bold" }}>ALT: {Math.round(state.pos.y)} m</div>
        <div style={{ fontSize: 18, fontWeight: "bold" }}>HDG: {Math.round((state.heading * 180) / Math.PI)}°</div>
        <div style={{ marginTop: 10, color: playerHealth <= 2 ? "#ff4444" : "#00ff88" }}>HP: {"●".repeat(Math.max(0, playerHealth))}{"○".repeat(Math.max(0, 5 - playerHealth))}</div>
        {showLaunchMessage && (
          <div style={{ marginTop: 10, color: "#ffff00", fontWeight: "bold", opacity: messageOpacity }}>MISSILE LAUNCHED!</div>
        )}
      </div>
    );
  }

  // Classic HUD - simple text
  if (preset === 'classic') {
    return (
      <div style={{ position: "fixed", top: 20, left: 20, color: "#00ff00", fontFamily: "monospace", fontSize: 16, zIndex: 9998 }}>
        <div>SPEED: {Math.round(state.speed)} M/S</div>
        <div>ALTITUDE: {Math.round(state.pos.y)} METERS</div>
        <div>HEADING: {Math.round((state.heading * 180) / Math.PI)} DEG</div>
        <div>PITCH: {Math.round(state.pitch * 180 / Math.PI)} DEG</div>
        <div>ROLL: {Math.round(state.roll * 180 / Math.PI)} DEG</div>
        <div style={{ color: playerHealth <= 2 ? "#ff0000" : "#00ff00" }}>HEALTH: {playerHealth}/5</div>
      </div>
    );
  }

  // Modern HUD - clean with transparent panels
  if (preset === 'modern') {
    return (
      <div style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 9998 }}>
        {/* Top left - Speed */}
        <div style={{ position: "absolute", top: 20, left: 20, background: "rgba(0,0,0,0.5)", padding: "10px 15px", borderRadius: 8, borderLeft: "3px solid #00ffff" }}>
          <div style={{ color: "#00ffff", fontSize: 11, fontFamily: "monospace" }}>SPEED</div>
          <div style={{ color: "#fff", fontSize: 24, fontFamily: "monospace", fontWeight: "bold" }}>{Math.round(state.speed)} <span style={{ fontSize: 12 }}>m/s</span></div>
        </div>
        {/* Top right - Altitude */}
        <div style={{ position: "absolute", top: 20, right: 20, background: "rgba(0,0,0,0.5)", padding: "10px 15px", borderRadius: 8, borderRight: "3px solid #00ff88" }}>
          <div style={{ color: "#00ff88", fontSize: 11, fontFamily: "monospace" }}>ALTITUDE</div>
          <div style={{ color: "#fff", fontSize: 24, fontFamily: "monospace", fontWeight: "bold" }}>{Math.round(state.pos.y)} <span style={{ fontSize: 12 }}>m</span></div>
        </div>
        {/* Bottom center - Health */}
        <div style={{ position: "absolute", bottom: 20, left: "50%", transform: "translateX(-50%)", background: "rgba(0,0,0,0.5)", padding: "10px 20px", borderRadius: 8, borderBottom: `3px solid ${playerHealth <= 2 ? "#ff4444" : "#00ff88"}` }}>
          <div style={{ color: playerHealth <= 2 ? "#ff4444" : "#00ff88", fontSize: 16, fontFamily: "monospace", fontWeight: "bold" }}>
            {"●".repeat(Math.max(0, playerHealth))}{"○".repeat(Math.max(0, 5 - playerHealth))}
          </div>
        </div>
        {/* Center - Pitch/Roll */}
        <div style={{ position: "absolute", bottom: 80, left: "50%", transform: "translateX(-50%)", color: "#fff", fontSize: 12, fontFamily: "monospace", textAlign: "center" }}>
          P: {Math.round(state.pitch * 180 / Math.PI)}° | R: {Math.round(state.roll * 180 / Math.PI)}°
        </div>
        {showLaunchMessage && (
          <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", color: "#ffff00", fontSize: 20, fontFamily: "monospace", fontWeight: "bold", textShadow: "0 0 20px #ffff00", opacity: messageOpacity }}>MISSILE LAUNCHED</div>
        )}
      </div>
    );
  }

  // Default HUD (current implementation) - Now with draggable elements
  return (
    <>
      {/* Speed */}
      <DraggableHUDElement id="speed" position={hudPositions.speed || {x: 2, y: 2}} onPositionChange={onHudPositionChange} editMode={editMode} size={hudSizes.speed || {}} onSizeChange={onHudSizeChange} isSelected={selectedElement === "speed"} onSelect={onSelectElement}>
        <div style={{ color: "#00ff88", fontFamily: "monospace", fontSize: 14, fontWeight: "bold", textShadow: "0 0 10px #00ff88" }}>
          SPEED: {Math.round(state.speed)} m/s
        </div>
      </DraggableHUDElement>

      {/* Altitude */}
      <DraggableHUDElement id="altitude" position={hudPositions.altitude || {x: 95, y: 2}} onPositionChange={onHudPositionChange} editMode={editMode} size={hudSizes.altitude || {}} onSizeChange={onHudSizeChange} isSelected={selectedElement === "altitude"} onSelect={onSelectElement}>
        <div style={{ color: "#00ff88", fontFamily: "monospace", fontSize: 14, fontWeight: "bold", textShadow: "0 0 10px #00ff88" }}>
          ALTITUDE: {Math.round(state.pos.y)} m
        </div>
      </DraggableHUDElement>

      {/* Heading */}
      <DraggableHUDElement id="heading" position={hudPositions.heading || {x: 2, y: 95}} onPositionChange={onHudPositionChange} editMode={editMode} size={hudSizes.heading || {}} onSizeChange={onHudSizeChange} isSelected={selectedElement === "heading"} onSelect={onSelectElement}>
        <div style={{ color: "#00ff88", fontFamily: "monospace", fontSize: 14, textShadow: "0 0 10px #00ff88" }}>
          HEADING: {Math.round((state.heading * 180) / Math.PI)}°
        </div>
      </DraggableHUDElement>

      {/* Health */}
      <DraggableHUDElement id="health" position={hudPositions.health || {x: 50, y: 95}} onPositionChange={onHudPositionChange} editMode={editMode} size={hudSizes.health || {}} onSizeChange={onHudSizeChange} isSelected={selectedElement === "health"} onSelect={onSelectElement}>
        <div style={{ color: playerHealth <= 2 ? "#ff4444" : "#00ff88", fontFamily: "monospace", fontSize: 14, fontWeight: "bold", textShadow: `0 0 10px ${playerHealth <= 2 ? "#ff4444" : "#00ff88"}` }}>
          HEALTH: {"●".repeat(Math.max(0, playerHealth))}{"○".repeat(Math.max(0, 5 - playerHealth))}
        </div>
      </DraggableHUDElement>

      {/* Missile */}
      <DraggableHUDElement id="missile" position={hudPositions.missile || {x: 95, y: 95}} onPositionChange={onHudPositionChange} editMode={editMode} size={hudSizes.missile || {}} onSizeChange={onHudSizeChange} isSelected={selectedElement === "missile"} onSelect={onSelectElement}>
        <div style={{ color: "#ffff00", fontFamily: "monospace", fontSize: 14, fontWeight: "bold", textShadow: "0 0 10px #ffff00" }}>
          {showLaunchMessage ? "🔒 MISSILE LOCKED!" : "MISSILE READY"}
        </div>
      </DraggableHUDElement>

      {/* Attitude indicator (SVG) - now draggable */}
      <DraggableComponent id="attitudeIndicator" position={hudPositions.attitudeIndicator || {x: 50, y: 50}} onPositionChange={onHudPositionChange} editMode={editMode} size={hudSizes.attitudeIndicator || {}} onSizeChange={onHudSizeChange} isSelected={selectedElement === "attitudeIndicator"} onSelect={onSelectElement}>
        <AttitudeIndicator state={state} />
      </DraggableComponent>

    </>
  );
}

/* ================== ATTITUDE INDICATOR (SVG) ================== */
function AttitudeIndicator({ state }) {
  if (!state) return null;

  const pitch = typeof state.pitch === 'number' ? state.pitch : 0; // radians
  const roll = typeof state.roll === 'number' ? state.roll : 0; // radians
  const pitchDeg = (pitch * 180) / Math.PI;
  const rollDeg = (roll * 180) / Math.PI;
  const roll360 = ((Math.round(rollDeg) % 360) + 360) % 360;
  const altitude = Math.round(state.pos?.y || 0);
  const speed = Math.round(state.speed || 0);
  // Visual mapping constants tuned to match reference design
  const WIDTH = 360;
  const HEIGHT = 220;
  const CX = WIDTH / 2;
  const CY = HEIGHT / 2 - 6;
  const R = 65;
  const PITCH_SCALE = 0.55; // px per degree
  const pitchOffset = -pitchDeg * PITCH_SCALE; // nose-up moves horizon down

  return (
    <div style={{ zIndex: 9999, pointerEvents: "none" }}>
      <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ overflow: "visible", display: 'block' }}>
        <defs>
          <linearGradient id="skyGrad" x1="0" x2="0" y1="0" y2="1">

          </linearGradient>
          <linearGradient id="groundGrad" x1="0" x2="0" y1="0" y2="1">

          </linearGradient>
          <filter id="softGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* outer bracketed circle */}
        <g>
          <circle cx={CX} cy={CY} r={R + 10} fill="none" stroke="#003e2e" strokeWidth={2} />
          <circle cx={CX} cy={CY} r={R} fill="none" stroke="#00ffd8" strokeWidth={1.6} style={{ filter: 'url(#softGlow)' }} />

          {/* bracket corners (like reference) */}
          {[[1,1],[-1,1],[-1,-1],[1,-1]].map((s, i) => {
            const bx = CX + s[0] * (R + 22);
            const by = CY + s[1] * (R + 22);
            const signX = s[0];
            const signY = s[1];
            return (
              <g key={i} transform={`translate(${bx}, ${by})`}>
                <line x1={0} y1={-6 * signY} x2={-12 * signX} y2={-6 * signY} stroke="#00ffd8" strokeWidth={2} />
                <line x1={-6 * signX} y1={0} x2={-6 * signX} y2={12 * signY} stroke="#00ffd8" strokeWidth={2} />
              </g>
            );
          })}
        </g>

        {/* masked horizon (rotates for roll, translates for pitch) */}
        <mask id="attMask">
          <rect x="0" y="0" width={WIDTH} height={HEIGHT} fill="#000" />
          <circle cx={CX} cy={CY} r={R} fill="#fff" />
        </mask>

        <g mask="url(#attMask)">
          <g transform={`rotate(${rollDeg}, ${CX}, ${CY})`}>
            <g transform={`translate(0, ${pitchOffset})`}>
              {/* Sky */}
              <rect x={CX - 800} y={CY - 800} width={1600} height={800} fill="url(#skyGrad)" />
              {/* Ground */}
              <rect x={CX - 800} y={CY} width={1600} height={800} fill="url(#groundGrad)" />

              {/* Slight curved horizon path */}
              <path d={`M ${CX - 600} ${CY} C ${CX - 300} ${CY + 6} ${CX + 300} ${CY + 6} ${CX + 600} ${CY}`} stroke="#ffd88a" strokeWidth={1.6} fill="none" />

              {/* Pitch lines */}
              {[...Array(11)].map((_, i) => {
                const deg = (i - 5) * 10; // -50..+50
                const y = CY + (-deg * PITCH_SCALE);
                const len = (i % 2 === 0) ? 40 : 22;
                return (
                  <g key={i} opacity={0.95}>
                    <line x1={CX - len} y1={y} x2={CX + len} y2={y} stroke="#cfefff" strokeWidth={i === 5 ? 2 : 1} />
                    {i !== 5 && <text x={CX + len + 6} y={y + 4} fontFamily="monospace" fontSize={10} fill="#cfefff">{Math.abs(deg)}</text>}
                  </g>
                );
              })}
            </g>
          </g>
        </g>

        {/* center reticle / aircraft symbol */}
        <g>
          <polygon points={`${CX - 10},${CY + 6} ${CX + 10},${CY + 6} ${CX},${CY - 8}`} fill="#00ffd8" opacity={0.98} />
          <rect x={CX - 34} y={CY + 8} width={68} height={4} rx={2} fill="#00ffd8" opacity={0.9} />
        </g>

        {/* top bank ticks and rotating pointer */}
        <g transform={`translate(${CX}, ${CY})`}>
          {[ -60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60 ].map((a, i) => {
            const angle = (a * Math.PI) / 180;
            const outer = R + 14;
            const inner = a % 30 === 0 ? R - 14 : R - 6;
            const x1 = Math.sin(angle) * inner;
            const y1 = -Math.cos(angle) * inner - 6;
            const x2 = Math.sin(angle) * outer;
            const y2 = -Math.cos(angle) * outer - 6;
            return <line key={i} x1={x1 + CX} y1={y1 + CY} x2={x2 + CX} y2={y2 + CY} stroke="#ffd88a" strokeWidth={a % 30 === 0 ? 2 : 1} />;
          })}

          {/* rotating orange bank indicator (small square) */}
          <g transform={`rotate(${rollDeg})`}>
            <rect x={CX - 8} y={CY - R - 22} width={10} height={8} rx={2} fill="#ff9933" stroke="#ffcc99" strokeWidth={0.8} />
          </g>
        </g>

        {/* side panels */}
        <g>
          
          <rect x={CX - R - 120} y={CY - 36} width={100} height={72} rx={10} fill="rgba(0,0,0,0.55)" stroke="#006a4d" />
          <text x={CX - R - 70} y={CY - 12} fontFamily="monospace" fontSize={12} fill="#00ffcc" fontWeight={700} textAnchor="middle">ALT</text>
          <text x={CX - R - 70} y={CY + 16} fontFamily="monospace" fontSize={18} fill="#ffffff" fontWeight={800} textAnchor="middle">{altitude} m</text>

          <rect x={CX + R + 20} y={CY - 36} width={100} height={72} rx={10} fill="rgba(0,0,0,0.55)" stroke="#006a4d" />
          <text x={CX + R + 70} y={CY - 8} fontFamily="monospace" fontSize={12} fill="#00ffcc" fontWeight={700} textAnchor="middle">SPD</text>
          <text x={CX + R + 70} y={CY + 12} fontFamily="monospace" fontSize={18} fill="#ffffff" fontWeight={800} textAnchor="middle">{speed} m/s</text>
        </g>

        {/* bottom numeric strip */}
        <g>
          <text x={CX} y={CY + R + 36} fontFamily="monospace" fontSize={14} fill="#ffffff" fontWeight={800} textAnchor="middle">P {Math.round(pitchDeg)}° • R {roll360}°</text>
        </g>
      </svg>
    </div>
  );
}

/* ================== WARNING SYSTEM ================== */
function WarningSystem({ state }) {
  if (!state) return null;
  return (
    <>
      {state.isOutOfBounds && (
        <div style={{ position: "fixed", top: 100, left: "50%", transform: "translateX(-50%)", background: "rgba(255, 0, 0, 0.7)", color: "#ff4444", padding: "12px 30px", borderRadius: 8, fontFamily: "monospace", fontWeight: "bold", fontSize: 16, textShadow: "0 0 10px #ff4444", border: "2px solid #ff4444", boxShadow: "0 0 20px #ff4444", zIndex: 9996, animation: "blink 0.5s infinite" }}>⚠ OUT OF BOUNDS ⚠</div>
      )}
      {state.stalkAlert && (
        <div style={{ position: "fixed", bottom: 300, right: 30, background: "rgba(255, 100, 0, 0.8)", color: "#ffaa00", padding: "15px 25px", borderRadius: 8, fontFamily: "monospace", fontWeight: "bold", fontSize: 14, textShadow: "0 0 10px #ffaa00", border: "2px solid #ffaa00", boxShadow: "0 0 20px #ffaa00", zIndex: 9996, animation: "pulse 0.8s infinite" }}>🎯 STALK ALERT</div>
      )}
      <style>{`@keyframes blink { 0%, 50% { opacity: 1; } 51%, 100% { opacity: 0.5; } } @keyframes pulse { 0%, 100% { opacity: 0.8; } 50% { opacity: 1; } }`}</style>
    </>
  );
}

/* ================== 3D AIM INDICATOR ================== */
function AimIndicator({ jetState, enemies }) {
  if (!jetState || !enemies || enemies.length === 0) return null;

  // Check for auto-lock target (within missile range and pitch direction)
  let lockedTarget = null;
  let lockedDist = Infinity;
  const lockRange = MISSILE_SPEED * MISSILE_LIFE;
  const lockConeAngle = Math.PI / 3;
  
  const jetDir = new THREE.Vector3(0, 0, -1)
    .applyAxisAngle(new THREE.Vector3(1, 0, 0), jetState.pitch)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), jetState.heading)
    .normalize();
  
  for (let enemy of enemies) {
    if (!enemy.isActive) continue;
    const dist = jetState.pos.distanceTo(enemy.pos);
    
    // Check if within missile range
    if (dist <= lockRange && dist < lockedDist) {
      const toEnemy = enemy.pos.clone().sub(jetState.pos).normalize();
      const angle = Math.acos(Math.min(1, Math.max(-1, jetDir.dot(toEnemy))));
      
      // Check if within cone
      if (angle < lockConeAngle) {
        lockedTarget = enemy;
        lockedDist = dist;
      }
    }
  }
  
  // If no lock, use nearest enemy
  let displayTarget = lockedTarget;
  if (!displayTarget) {
    let nearestEnemy = null;
    let nearestDist = Infinity;
    for (let enemy of enemies) {
      if (!enemy.isActive) continue;
      const dist = jetState.pos.distanceTo(enemy.pos);
      if (dist < nearestDist) { nearestDist = dist; nearestEnemy = enemy; }
    }
    displayTarget = nearestEnemy;
  }
  
  if (!displayTarget) return null;

  const aimDirection = displayTarget.pos.clone().sub(jetState.pos).normalize();
  const aimPoint = displayTarget.pos.clone();
  const indicatorColor = lockedTarget ? "#ff0000" : "#00ff88";
  const aimDist = jetState.pos.distanceTo(displayTarget.pos);

  return (
    <group position={[aimPoint.x, aimPoint.y, aimPoint.z]}>
      <mesh>
        <sphereGeometry args={[20, 16, 16]} />
        <meshStandardMaterial color={indicatorColor} emissive={indicatorColor} wireframe />
      </mesh>
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={2} itemSize={3} array={new Float32Array([
            0,0,0,
            -aimDirection.x * aimDist, -aimDirection.y * aimDist, -aimDirection.z * aimDist
          ])} />
        </bufferGeometry>
        <lineBasicMaterial attach="material" color={indicatorColor} linewidth={2} />
      </lineSegments>
    </group>
  );
}

/* ================== JOYSTICK ================== */
function Joystick({ onJoystickMove, settings = {}, layout, disabled = false }) {
  const joystickRef = useRef();
  const thumbRef = useRef();
  const activePointerRef = useRef(null); // Track pointer ID for multi-touch
  const [thumbPos, setThumbPos] = useState({ x: 0, y: 0 });
  const [inputStrength, setInputStrength] = useState(0);
  
  // Default settings
  const deadzone = settings.deadzone !== undefined ? settings.deadzone : 0.15;
  const sensitivity = settings.sensitivity !== undefined ? settings.sensitivity : 1;
  const invertX = settings.invertX || false;
  const invertY = settings.invertY || false;
  
  const baseStyle = layout ? { position: "absolute", inset: 0, width: "100%", height: "100%" } : { position: "fixed", bottom: 30, right: 30, width: 120, height: 120 };

  const updateJoystick = useCallback((clientX, clientY) => {
    if (!joystickRef.current || activePointerRef.current === null) return;
    const rect = joystickRef.current.getBoundingClientRect();
    let deltaX = (clientX - rect.left - rect.width / 2) / (rect.width / 2);
    let deltaY = (clientY - rect.top - rect.height / 2) / (rect.height / 2);

    let normalizedX = Math.max(-1, Math.min(1, deltaX));
    let normalizedY = Math.max(-1, Math.min(1, deltaY));
    const magnitude = Math.hypot(normalizedX, normalizedY);

    if (magnitude < deadzone) {
      setInputStrength(0);
      setThumbPos({ x: 0, y: 0 });
      onJoystickMove({ x: 0, y: 0 });
    } else {
      const normalizedMag = Math.min(magnitude, 1);
      normalizedX = (normalizedX / magnitude) * normalizedMag;
      normalizedY = (normalizedY / magnitude) * normalizedMag;
      
      // Apply invert settings
      if (invertX) normalizedX = -normalizedX;
      if (invertY) normalizedY = -normalizedY;
      
      // Apply sensitivity multiplier
      normalizedX *= sensitivity;
      normalizedY *= sensitivity;
      
      // Clamp after sensitivity multiplication
      normalizedX = Math.max(-1, Math.min(1, normalizedX));
      normalizedY = Math.max(-1, Math.min(1, normalizedY));
      
      setInputStrength(normalizedMag);
      setThumbPos({ x: normalizedX * 45, y: normalizedY * 45 });
      onJoystickMove({ x: normalizedX, y: normalizedY });
    }
  }, [deadzone, sensitivity, invertX, invertY, onJoystickMove]);

  const handlePointerDown = useCallback((e) => { 
    if (disabled) return;
    activePointerRef.current = e.pointerId; 
    updateJoystick(e.clientX, e.clientY); 
  }, [updateJoystick, disabled]);
  
  const handlePointerMove = useCallback((e) => { 
    if (activePointerRef.current !== e.pointerId) return; 
    updateJoystick(e.clientX, e.clientY); 
  }, [updateJoystick]);
  
  const handlePointerUp = useCallback((e) => { 
    if (activePointerRef.current !== e.pointerId) return; 
    activePointerRef.current = null; 
    setThumbPos({ x: 0, y: 0 }); 
    setInputStrength(0); 
    onJoystickMove({ x: 0, y: 0 }); 
  }, [onJoystickMove]);

  useEffect(() => { 
    // Optimized: Passive event listeners with multi-touch support
    window.addEventListener("pointermove", handlePointerMove, { passive: true }); 
    window.addEventListener("pointerup", handlePointerUp, { passive: true }); 
    window.addEventListener("pointercancel", handlePointerUp, { passive: true }); 
    return () => { 
      window.removeEventListener("pointermove", handlePointerMove); 
      window.removeEventListener("pointerup", handlePointerUp); 
      window.removeEventListener("pointercancel", handlePointerUp); 
    }; 
  }, [handlePointerMove, handlePointerUp]);

  const baseColor = `rgba(0, 100, 255, ${0.2 + inputStrength * 0.3})`;
  const glowColor = `rgba(0, ${100 + inputStrength * 155}, 255, ${0.6 + inputStrength * 0.4})`;

  return (
    <div ref={joystickRef} onPointerDown={handlePointerDown} style={{ ...baseStyle, borderRadius: "50%", background: disabled ? "rgba(100,100,100,0.3)" : baseColor, border: `3px solid ${disabled ? "#666" : glowColor}`, boxShadow: disabled ? "none" : `0 0 20px ${glowColor}, inset 0 0 20px ${glowColor}`, zIndex: 9998, cursor: disabled ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", userSelect: "none", touchAction: "none", transition: "all 0.1s ease-out", WebkitTouchCallout: "none", opacity: disabled ? 0.5 : 1 }}>
      <div style={{ position: "absolute", width: 90, height: 90, borderRadius: "50%", border: `1px solid ${disabled ? "rgba(100,100,100,0.3)" : "rgba(0, 150, 255, 0.3)"}`, pointerEvents: "none" }} />
      <div ref={thumbRef} style={{ position: "absolute", width: 35, height: 35, borderRadius: "50%", background: disabled ? "rgba(100,100,100,0.5)" : `radial-gradient(circle at 30% 30%, rgba(100, 200, 255, ${0.8 + inputStrength * 0.2}), rgba(0, 100, 255, ${0.6 + inputStrength * 0.4}))`, boxShadow: disabled ? "none" : `0 0 ${10 + inputStrength * 10}px rgba(0, 150, 255, ${0.7 + inputStrength * 0.3})`, pointerEvents: "none", transform: `translate(${thumbPos.x}px, ${thumbPos.y}px)`, transition: inputStrength > 0 ? "none" : "all 0.2s ease-out", border: `2px solid ${disabled ? "rgba(100,100,100,0.5)" : "rgba(150, 220, 255, 0.8)"}` }} />
    </div>
  );
}

/* ================== BUTTON CONTROLS ================== */
function ButtonControls({ onInput, disabled = false }) {
  const activeButtons = useRef({ up: false, down: false, left: false, right: false, upLeft: false, upRight: false, downLeft: false, downRight: false });
  
  const handleButtonDown = (dir) => {
    if (disabled) return;
    activeButtons.current[dir] = true;
    updateInput();
  };
  
  const handleButtonUp = (dir) => {
    if (disabled) return;
    activeButtons.current[dir] = false;
    updateInput();
  };
  
  const updateInput = () => {
    const { up, down, left, right, upLeft, upRight, downLeft, downRight } = activeButtons.current;
    let x = 0;
    let y = 0;
    if (left || upLeft || downLeft) x -= 1;
    if (right || upRight || downRight) x += 1;
    if (up || upLeft || upRight) y += 1;
    if (down || downLeft || downRight) y -= 1;
    
    const magnitude = Math.hypot(x, y);
    if (magnitude > 0) {
      x = x / magnitude;
      y = y / magnitude;
    }
    onInput({ x, y });
  };
  
  const buttonStyle = {
    width: 44,
    height: 44,
    background: "rgba(0, 100, 255, 0.3)",
    border: "2px solid rgba(0, 150, 255, 0.8)",
    borderRadius: 8,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#00aaff",
    fontSize: 14,
    fontFamily: "monospace",
    cursor: disabled ? "not-allowed" : "pointer",
    userSelect: "none",
    touchAction: "none",
    opacity: disabled ? 0.5 : 1,
  };
  
  const diagButtonStyle = {
    ...buttonStyle,
    width: 38,
    height: 38,
    fontSize: 12,
    background: "rgba(0, 80, 200, 0.25)",
  };
  
  return (
    <div style={{ display: "grid", gridTemplateColumns: "38px 44px 38px", gridTemplateRows: "38px 44px 38px", gap: 3, position: "relative", width: 130, height: 130, touchAction: "none" }}>
      {/* Diagonal buttons - top row */}
      <div
        onPointerDown={() => handleButtonDown("upLeft")}
        onPointerUp={() => handleButtonUp("upLeft")}
        onPointerLeave={() => handleButtonUp("upLeft")}
        style={{ ...diagButtonStyle, gridColumn: 1, gridRow: 1 }}
      >
        ↖
      </div>
      <div
        onPointerDown={() => handleButtonDown("up")}
        onPointerUp={() => handleButtonUp("up")}
        onPointerLeave={() => handleButtonUp("up")}
        style={{ ...buttonStyle, gridColumn: 2, gridRow: 1 }}
      >
        ▲
      </div>
      <div
        onPointerDown={() => handleButtonDown("upRight")}
        onPointerUp={() => handleButtonUp("upRight")}
        onPointerLeave={() => handleButtonUp("upRight")}
        style={{ ...diagButtonStyle, gridColumn: 3, gridRow: 1 }}
      >
        ↗
      </div>
      
      {/* Middle row */}
      <div
        onPointerDown={() => handleButtonDown("left")}
        onPointerUp={() => handleButtonUp("left")}
        onPointerLeave={() => handleButtonUp("left")}
        style={{ ...buttonStyle, gridColumn: 1, gridRow: 2 }}
      >
        ◀
      </div>
      <div
        style={{ ...buttonStyle, gridColumn: 2, gridRow: 2, background: "rgba(0, 50, 100, 0.3)", cursor: "default" }}
      >
        +
      </div>
      <div
        onPointerDown={() => handleButtonDown("right")}
        onPointerUp={() => handleButtonUp("right")}
        onPointerLeave={() => handleButtonUp("right")}
        style={{ ...buttonStyle, gridColumn: 3, gridRow: 2 }}
      >
        ▶
      </div>
      
      {/* Bottom row */}
      <div
        onPointerDown={() => handleButtonDown("downLeft")}
        onPointerUp={() => handleButtonUp("downLeft")}
        onPointerLeave={() => handleButtonUp("downLeft")}
        style={{ ...diagButtonStyle, gridColumn: 1, gridRow: 3 }}
      >
        ↙
      </div>
      <div
        onPointerDown={() => handleButtonDown("down")}
        onPointerUp={() => handleButtonUp("down")}
        onPointerLeave={() => handleButtonUp("down")}
        style={{ ...buttonStyle, gridColumn: 2, gridRow: 3 }}
      >
        ▼
      </div>
      <div
        onPointerDown={() => handleButtonDown("downRight")}
        onPointerUp={() => handleButtonUp("downRight")}
        onPointerLeave={() => handleButtonUp("downRight")}
        style={{ ...diagButtonStyle, gridColumn: 3, gridRow: 3 }}
      >
        ↘
      </div>
    </div>
  );
}

/* ================== SPEED LINES EFFECT ================== */
function SpeedLines({ jetState }) {
  const lineGroupRef = useRef();
  const linesRef = useRef([]);

  useFrame(() => {
    if (!jetState || !lineGroupRef.current) return;
    const speed = jetState.speed || 0;
    const intensity = Math.min(speed / 200, 1);

    if (speed > 80 && Math.random() < intensity * 0.2) {
      // Simplified: Use constant material instead of creating new ones each frame
      const color = Math.floor(0.1 * 255 + intensity * 0.2 * 255);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3((Math.random() - 0.5) * 200, (Math.random() - 0.5) * 200, 50),
          new THREE.Vector3((Math.random() - 0.5) * 200, (Math.random() - 0.5) * 200, -300)
        ]),
        new THREE.LineBasicMaterial({ color: `#ff${Math.floor(100 + intensity * 100).toString(16)}00`, linewidth: 1 })
      );

      lineGroupRef.current.add(line);
      linesRef.current.push({ line, age: 0, startOpacity: intensity * 0.4 });
    }

    // Reduce max speed lines from unlimited to 50
    if (linesRef.current.length > 50) {
      const removed = linesRef.current.shift();
      lineGroupRef.current.remove(removed.line);
    }

    linesRef.current = linesRef.current.filter((item) => {
      item.age += 1;
      item.line.position.z -= (jetState.speed || 0) * 0.01;
      
      // Update material color instead of opacity
      const fade = 1 - item.age / 60;
      if (fade <= 0) { 
        lineGroupRef.current.remove(item.line); 
        return false; 
      }
      return true;
    });
  });

  return <group ref={lineGroupRef} />;
}

/* ================== BLAST EFFECT ================== */
function Blast({ pos, intensity = 1 }) {
  const ref = useRef();
  const age = useRef(0);
  const maxAge = 1.5;
  const { scene: fireScene } = useGLTF("/fire.glb");

  const fireModel = useMemo(() => {
    const m = fireScene.clone();
    m.traverse(o => {
      if (o.isMesh) {
        o.material = new THREE.MeshBasicMaterial({ 
          color: "#ff8844",
          toneMapped: false
        });
      }
    });
    return m;
  }, [fireScene]);

  useFrame(() => {
    if (!ref.current) return;
    age.current += 0.016;
    
    // Scale up and fade out
    const progress = age.current / maxAge;
    const scale = 1.5 + progress * 4000;
    const opacity = Math.max(0, 1 - progress);
    
    ref.current.scale.set(scale, scale, scale);
    
    // Update opacity of all meshes
    ref.current.traverse(o => {
      if (o.isMesh) {
        o.material.opacity = opacity;
        o.material.transparent = true;
      }
    });
  });

  return (
    <group ref={ref} position={[pos.x, pos.y, pos.z]}>
      {/* Fire model */}
      <primitive object={fireModel} />
      
      {/* Flash light */}
      <pointLight 
        position={[0, 30, 0]} 
        intensity={8 * Math.max(0, 1 - age.current / 0.3)} 
        color="#ffaa44" 
        distance={200} 
      />
    </group>
  );
}

/* ================== CRASH FIRE EFFECT ================== */
function CrashFire({ position }) {
  const ref = useRef();
  const age = useRef(0);
  const maxAge = 3;
  const { scene: fireScene } = useGLTF("/fire.glb");

  const fireModel = useMemo(() => {
    const m = fireScene.clone();
    m.traverse(o => {
      if (o.isMesh) {
        o.material = new THREE.MeshBasicMaterial({ 
          color: "#ff4400",
          toneMapped: false
        });
      }
    });
    return m;
  }, [fireScene]);

  useFrame(() => {
    if (!ref.current) return;
    age.current += 0.016;
    
    const progress = age.current / maxAge;
    const scale = 50 + progress * 150;
    const opacity = Math.max(0, 1 - progress);
    
    ref.current.scale.set(scale, scale, scale);
    
    ref.current.traverse(o => {
      if (o.isMesh) {
        o.material.opacity = opacity;
        o.material.transparent = true;
      }
    });
  });

  return (
    <group ref={ref} position={[position.x, position.y, position.z]}>
      <primitive object={fireModel} />
      <pointLight 
        position={[0, 20, 0]} 
        intensity={15 * Math.max(0, 1 - age.current / maxAge)} 
        color="#ff6600" 
        distance={500} 
      />
    </group>
  );
}

/* ================== MISSILE ================= */
function Missile({ data, onEnd, onPositionUpdate }) {
  const ref = useRef();
  const vel = useRef(new THREE.Vector3());
  const life = useRef(0);
  const trail = useRef([]);
  const { scene } = useGLTF("/missile.glb");
  const lockedTarget = useRef(data.lockedTarget);

  // Initialize immediately without waiting
  if (!ref.current || life.current === 0) {
    if (ref.current) {
      ref.current.position.copy(data.pos);
      vel.current.copy(data.dir).multiplyScalar(MISSILE_SPEED);
      lockedTarget.current = data.lockedTarget;
    }
  }

  const model = useMemo(() => {
    const m = scene.clone();
    m.traverse(o => o.isMesh && (o.material = new THREE.MeshBasicMaterial({ color: "orange" })));
    m.scale.set(15, 15, 15);
    m.rotation.x = Math.PI / 2;
    return m;
  }, [scene]);

  useEffect(() => {
    ref.current.position.copy(data.pos);
    vel.current.copy(data.dir).multiplyScalar(MISSILE_SPEED);
    lockedTarget.current = data.lockedTarget;
    life.current = 0; // Reset life on new data
  }, [data]);

  useFrame((_, dt) => {
    life.current += dt;
    
    // Auto-lock homing: if target exists and is active, guide missile towards it
    if (lockedTarget.current && lockedTarget.current.isActive) {
      const targetPos = lockedTarget.current.pos.clone();
      const missilePos = ref.current.position;
      const toTarget = targetPos.clone().sub(missilePos);
      const distToTarget = toTarget.length();
      
      // Collision detection - 80 unit radius for hit
      if (distToTarget < 80) {
        lockedTarget.current.health--;
        lockedTarget.current.isDamaged = true; // Mark as damaged
        onEnd({ hasHit: true, pos: ref.current.position.clone(), target: lockedTarget.current });
        return;
      }
      
      // Only home if within reasonable range
      if (distToTarget > 10) {
        const targetDir = toTarget.normalize();
        
        // Smooth guidance: gradually turn towards target
        const turnSpeed = 3; // How quickly missile turns towards target
        const currentDir = vel.current.clone().normalize();
        const desiredDir = currentDir.lerp(targetDir, dt * turnSpeed);
        
        vel.current.copy(desiredDir).multiplyScalar(MISSILE_SPEED);
      }
    }
    
    ref.current.position.addScaledVector(vel.current, dt);
    ref.current.lookAt(ref.current.position.clone().add(vel.current));

    // Spinning animation for visual interest
    ref.current.rotation.z += dt * 4;

    trail.current.push(ref.current.position.clone());
    if (trail.current.length > 60) trail.current.shift();

    // Update parent about position
    onPositionUpdate(ref.current.position.clone());

    if (life.current > MISSILE_LIFE) onEnd({ hasHit: false });
  });

  const progress = life.current / MISSILE_LIFE;
  const glowIntensity = Math.sin(life.current * 6) * 0.3 + 0.7;
  const isLocked = lockedTarget.current && lockedTarget.current.isActive;

  return (
    <>
      <group ref={ref} scale={0.01} frustumCulled={false}>
        {/* Main body with emissive glow - changes color when locked */}
        <mesh>
          <coneGeometry args={[8, 30, 16]} />
          <meshBasicMaterial 
            color={isLocked ? "#00ff88" : "#ff6600"}
            toneMapped={false}
          />
        </mesh>

        {/* Outer glow shell - green when locked */}
        <mesh scale={1.4}>
          <coneGeometry args={[8, 30, 16]} />
          <meshBasicMaterial 
            color={isLocked ? "#00ff88" : "#ffaa00"} 
            transparent 
            opacity={glowIntensity * 0.4}
            side={THREE.BackSide}
            toneMapped={false}
          />
        </mesh>

        {/* Bright core light - green when locked */}
        <mesh scale={0.6}>
          <sphereGeometry args={[8, 12, 12]} />
          <meshBasicMaterial 
            color={isLocked ? "#00ffaa" : "#ffff00"}
            toneMapped={false}
          />
        </mesh>

        {/* Lock indicator ring when homing */}
        {isLocked && (
          <mesh scale={1.8} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[10, 2, 8, 12]} />
            <meshBasicMaterial 
              color="#00ff88"
              toneMapped={false}
            />
          </mesh>
        )}

        <primitive object={model} />
      </group>

      {/* Enhanced trail with gradient */}
      <MissileTrail points={trail.current} progress={progress} isLocked={isLocked} />

      {/* Realistic smoke trail */}
      <MissileSmoke target={ref} life={life.current} isLocked={isLocked} />

      <MissileCam target={ref} />
    </>
  );
}

/* Separate component for smoke particles to avoid hook violations */
function SmokeParticle({ particle, smokeScene, isLocked }) {
  const fadeStart = particle.maxAge * 0.65;
  const opacity = particle.age < fadeStart 
    ? 1 
    : 1 - (particle.age - fadeStart) / (particle.maxAge - fadeStart);

  const smokeModel = useMemo(() => {
    const m = smokeScene.clone();
    m.traverse(o => {
      if (o.isMesh) {
        o.material = new THREE.MeshBasicMaterial({ 
          color: "#999999",
          transparent: true,
          opacity: Math.max(0, opacity * 0.6),
          toneMapped: false
        });
      }
    });
    return m;
  }, [smokeScene, opacity]);

  return (
    <group 
      position={[particle.pos.x, particle.pos.y, particle.pos.z]} 
      scale={particle.size}
      frustumCulled={false}
    >
      <primitive object={smokeModel} />
    </group>
  );
}

function MissileSmoke({ target, life, isLocked }) {
  const particlesRef = useRef([]);
  const groupRef = useRef();
  const { scene: smokeScene } = useGLTF("/smoke.glb");

  useFrame((_, dt) => {
    if (!target.current || !groupRef.current) return;

    // Spawn fewer smoke puffs - major optimization
    const spawnChance = isLocked ? 0.15 : 0.08;
    if (Math.random() < spawnChance) {
      const angle = Math.random() * Math.PI * 2;
      const spreadRadius = 5 + Math.random() * 3;
      
      particlesRef.current.push({
        pos: target.current.position.clone().add(
          new THREE.Vector3(
            Math.cos(angle) * spreadRadius,
            Math.random() * 2,
            Math.sin(angle) * spreadRadius
          )
        ),
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 10,
          Math.random() * 8 + 2,
          (Math.random() - 0.5) * 10
        ),
        age: 0,
        maxAge: 1.5 + Math.random() * 1,
        size: 0.5 + Math.random() * 0.8,
        rotation: [Math.random() * Math.PI * 2, Math.random() * Math.PI * 2, Math.random() * Math.PI * 2],
      });
    }

    // Keep max 30 particles at once (was unlimited before)
    if (particlesRef.current.length > 30) {
      particlesRef.current = particlesRef.current.slice(-30);
    }

    // Update particles
    particlesRef.current = particlesRef.current.filter(p => {
      p.age += dt;
      p.pos.addScaledVector(p.vel, dt);
      p.vel.y -= 3 * dt;
      p.vel.multiplyScalar(0.97);
      p.size += dt * 0.3;
      return p.age < p.maxAge;
    });
  });

  return (
    <group ref={groupRef} frustumCulled={false}>
      {particlesRef.current.map((p, i) => (
        <SmokeParticle key={i} particle={p} smokeScene={smokeScene} isLocked={isLocked} />
      ))}
    </group>
  );
}

function MissileTrail({ points, progress, isLocked }) {
  const smokeRef = useRef([]);
  const groupRef = useRef();
  const lastProcessedIndex = useRef(0);

  useFrame(() => {
    if (!groupRef.current || points.length < 2) return;

    // Reduce trail particles - only sample every Nth point
    const sampleRate = 3;
    for (let i = lastProcessedIndex.current; i < points.length; i += sampleRate) {
      const point = points[i];
      
      // Create only 1 smoke puff per point instead of 3
      for (let j = 0; j < 1; j++) {
        const offsetAngle = Math.random() * Math.PI * 2;
        const offsetRadius = 4 + Math.random() * 2;
        
        smokeRef.current.push({
          pos: point.clone().add(
            new THREE.Vector3(
              Math.cos(offsetAngle) * offsetRadius,
              Math.random() * 1.5,
              Math.sin(offsetAngle) * offsetRadius
            )
          ),
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 8,
            Math.random() * 6 + 1,
            (Math.random() - 0.5) * 8
          ),
          age: 0,
          maxAge: 1.5 + Math.random() * 0.8,
          size: 4 + Math.random() * 6,
          opacity: 0.3 + Math.random() * 0.2,
        });
      }
    }
    lastProcessedIndex.current = points.length;

    // Keep max 25 trail particles
    if (smokeRef.current.length > 25) {
      smokeRef.current = smokeRef.current.slice(-25);
    }

    // Update smoke particles
    smokeRef.current = smokeRef.current.filter(p => {
      p.age += 0.016;
      p.pos.addScaledVector(p.vel, 0.016);
      p.vel.y -= 2 * 0.016;
      p.vel.multiplyScalar(0.96);
      p.size += 0.016 * 3;
      return p.age < p.maxAge;
    });
  });

  return (
    <group ref={groupRef} frustumCulled={false}>
      {smokeRef.current.map((p, i) => {
        // Fade out effect
        const fadeStart = p.maxAge * 0.65;
        const opacity = p.age < fadeStart 
          ? p.opacity 
          : p.opacity * (1 - (p.age - fadeStart) / (p.maxAge - fadeStart));
        
        const smokeColor = isLocked ? "#444444" : "#666666";
        
        return (
          <mesh 
            key={i} 
            position={[p.pos.x, p.pos.y, p.pos.z]} 
            scale={p.size}
            frustumCulled={false}
          >
            <sphereGeometry args={[1, 6, 6]} />
            <meshBasicMaterial 
              color={smokeColor}
              transparent 
              opacity={Math.max(0, opacity * 0.45)}
              toneMapped={false}
            />
          </mesh>
        );
      })}
    </group>
  );
}

/* ================= MISSILE CAMERA ================= */
function MissileCam({ target }) {
  return null; // Disabled - was showing orange square aim
}



/* ================== SETTINGS POPUP ================== */
function SettingsPopup({ isOpen, onClose, joystickSettings, onJoystickSettingsChange, hudPreset, onHudPresetChange, customPresets, setCustomPresets, onResetHudPositions, onResetHudSizes, currentPositions = {}, currentSizes = {} }) {
  if (!isOpen) return null;

  const presetOptions = [
    { value: 'default', label: 'Default (Current)', description: 'Full HUD with attitude indicator' },
    { value: 'minimal', label: 'Minimal', description: 'Speed, Altitude, Heading only' },
    { value: 'classic', label: 'Classic', description: 'Simple text-based HUD' },
    { value: 'modern', label: 'Modern', description: 'Clean with transparent panels' },
  ];

  const [editingPreset, setEditingPreset] = useState(null);
  const [newPresetName, setNewPresetName] = useState('');

  // Default custom preset structure
  const getDefaultPreset = (name) => ({
    name,
    showSpeed: true,
    showAltitude: true,
    showHeading: true,
    showHealth: true,
    showAttitude: false,
    showMissileMsg: true,
    color: "#00ff88",
    fontSize: 14,
    // Position settings (x, y in percentage 0-100)
    speed: { x: 5, y: 5, size: 16 },
    altitude: { x: 85, y: 5, size: 16 },
    heading: { x: 5, y: 10, size: 12 },
    health: { x: 5, y: 85, size: 14 },
    attitude: { x: 50, y: 50, size: 200 },
    missileMsg: { x: 50, y: 40, size: 18 },
  });

  return (
    <div style={{
      position: "fixed",
      inset: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "rgba(0, 0, 0, 0.85)",
      zIndex: 99998,
      padding: "10px",
      overflow: "auto"
    }}>
      <div style={{
        background: "linear-gradient(135deg, #111a33 0%, #1a0f33 100%)",
        border: "3px solid #00aaff",
        borderRadius: 12,
        padding: "20px",
        width: "100%",
        maxWidth: "450px",
        maxHeight: "90vh",
        overflowY: "auto",
        boxShadow: "0 0 40px rgba(0, 150, 255, 0.5), 0 0 20px rgba(100, 0, 255, 0.3)",
        color: "#00ff88"
      }}>
        <h1 style={{ textAlign: "center", color: "#00aaff", fontSize: "clamp(22px, 5vw, 28px)", fontFamily: "monospace", textShadow: "0 0 10px #00aaff", marginBottom: 20, marginTop: 0 }}>⚙️ SETTINGS</h1>

        {/* Joystick Deadzone Setting */}
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: "block", fontSize: "clamp(12px, 3vw, 14px)", fontWeight: "bold", marginBottom: 8, color: "#00ffaa", fontFamily: "monospace" }}>JOYSTICK DEADZONE: {joystickSettings.deadzone.toFixed(2)}</label>
          <input
            type="range"
            min="0"
            max="0.5"
            step="0.01"
            value={joystickSettings.deadzone}
            onChange={(e) => onJoystickSettingsChange({ ...joystickSettings, deadzone: parseFloat(e.target.value) })}
            style={{
              width: "100%",
              height: 10,
              borderRadius: 4,
              background: "rgba(0, 200, 255, 0.3)",
              outline: "none",
              cursor: "pointer",
              accentColor: "#00ff88"
            }}
          />
          <div style={{ fontSize: "clamp(10px, 2.5vw, 11px)", color: "#888888", marginTop: 4, fontFamily: "monospace" }}>Lower = more sensitive</div>
        </div>

        {/* Joystick Sensitivity Setting */}
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: "block", fontSize: "clamp(12px, 3vw, 14px)", fontWeight: "bold", marginBottom: 8, color: "#00ffaa", fontFamily: "monospace" }}>JOYSTICK SENSITIVITY: {joystickSettings.sensitivity.toFixed(2)}x</label>
          <input
            type="range"
            min="0.5"
            max="2"
            step="0.1"
            value={joystickSettings.sensitivity}
            onChange={(e) => onJoystickSettingsChange({ ...joystickSettings, sensitivity: parseFloat(e.target.value) })}
            style={{
              width: "100%",
              height: 10,
              borderRadius: 4,
              background: "rgba(0, 200, 255, 0.3)",
              outline: "none",
              cursor: "pointer",
              accentColor: "#00ff88"
            }}
          />
          <div style={{ fontSize: "clamp(10px, 2.5vw, 11px)", color: "#888888", marginTop: 4, fontFamily: "monospace" }}>Input multiplier</div>
        </div>

        {/* Invert X Setting */}
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: "flex", alignItems: "center", cursor: "pointer", fontSize: "clamp(12px, 3vw, 14px)", fontWeight: "bold", color: "#00ffaa", fontFamily: "monospace", minHeight: "44px" }}>
            <input
              type="checkbox"
              checked={joystickSettings.invertX}
              onChange={(e) => onJoystickSettingsChange({ ...joystickSettings, invertX: e.target.checked })}
              style={{
                marginRight: 10,
                width: 20,
                height: 20,
                cursor: "pointer",
                accentColor: "#00ff88",
                minWidth: "20px"
              }}
            />
            INVERT X AXIS
          </label>
        </div>

        {/* Invert Y Setting */}
        <div style={{ marginBottom: 20 }}>
          <label style={{ display: "flex", alignItems: "center", cursor: "pointer", fontSize: "clamp(12px, 3vw, 14px)", fontWeight: "bold", color: "#00ffaa", fontFamily: "monospace", minHeight: "44px" }}>
            <input
              type="checkbox"
              checked={joystickSettings.invertY}
              onChange={(e) => onJoystickSettingsChange({ ...joystickSettings, invertY: e.target.checked })}
              style={{
                marginRight: 10,
                width: 20,
                height: 20,
                cursor: "pointer",
                accentColor: "#00ff88",
                minWidth: "20px"
              }}
            />
            INVERT Y AXIS
          </label>
        </div>

        {/* Reset HUD Positions Button */}
        <button
          onClick={() => {
            onResetHudPositions();
          }}
          style={{
            width: "100%",
            padding: "10px 16px",
            background: "rgba(0, 150, 255, 0.3)",
            border: "2px solid #00aaff",
            color: "#00aaff",
            fontSize: "clamp(12px, 3vw, 14px)",
            fontFamily: "monospace",
            fontWeight: "bold",
            borderRadius: 8,
            cursor: "pointer",
            marginBottom: 10,
            transition: "all 0.2s ease"
          }}
        >
          🔄 RESET HUD POSITIONS
        </button>

        {/* Reset HUD Sizes Button */}
        <button
          onClick={() => {
            onResetHudSizes();
          }}
          style={{
            width: "100%",
            padding: "10px 16px",
            background: "rgba(255, 150, 0, 0.3)",
            border: "2px solid #ffaa00",
            color: "#ffaa00",
            fontSize: "clamp(12px, 3vw, 14px)",
            fontFamily: "monospace",
            fontWeight: "bold",
            borderRadius: 8,
            cursor: "pointer",
            marginBottom: 20,
            transition: "all 0.2s ease"
          }}
        >
          🔄 RESET HUD SIZES
        </button>

        {/* Custom Presets Section */}
        <div style={{ marginBottom: 20, padding: "12px", background: "rgba(100, 50, 0, 0.15)", borderRadius: 8, border: "1px solid rgba(255, 150, 0, 0.4)" }}>
          <label style={{ display: "block", fontSize: "clamp(12px, 3vw, 14px)", fontWeight: "bold", marginBottom: 10, color: "#ffaa00", fontFamily: "monospace" }}>CUSTOM PRESETS</label>
          
          {/* Create New Preset */}
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder="Custom preset name..."
              style={{
                flex: 1,
                padding: "8px 10px",
                background: "rgba(0,0,0,0.5)",
                border: "1px solid #ff8800",
                borderRadius: 4,
                color: "#fff",
                fontSize: 12,
                fontFamily: "monospace"
              }}
            />
            <button
              onClick={() => {
                if (newPresetName.trim()) {
                  const newPreset = getDefaultPreset(newPresetName.trim());
                  const updated = [...customPresets, newPreset];
                  setCustomPresets(updated);
                  localStorage.setItem('customHudPresets', JSON.stringify(updated));
                  onHudPresetChange(newPresetName.trim());
                  setEditingPreset(newPreset);
                  setNewPresetName('');
                }
              }}
              disabled={!newPresetName.trim()}
              style={{
                padding: "8px 12px",
                background: newPresetName.trim() ? "rgba(0, 255, 100, 0.3)" : "rgba(100,100,100,0.3)",
                border: "1px solid #00ff88",
                borderRadius: 4,
                color: newPresetName.trim() ? "#00ff88" : "#888",
                fontSize: 11,
                fontFamily: "monospace",
                cursor: newPresetName.trim() ? "pointer" : "not-allowed"
              }}
            >
              + CREATE
            </button>
          </div>

          {/* Save Current Layout Button */}
          <button
            onClick={() => {
              if (newPresetName.trim()) {
                const newPreset = {
                  name: newPresetName.trim(),
                  color: "#00ff88",
                  description: "Custom layout",
                  speed: currentPositions.speed || { x: 2, y: 2 },
                  altitude: currentPositions.altitude || { x: 95, y: 2 },
                  heading: currentPositions.heading || { x: 2, y: 95 },
                  health: currentPositions.health || { x: 50, y: 95 },
                  missile: currentPositions.missile || { x: 95, y: 95 },
                  attitude: currentPositions.attitudeIndicator || { x: 50, y: 50 },
                  joystick: currentPositions.joystick || { x: 8, y: 75 },
                  speedController: currentPositions.speedController || { x: 5, y: 50 },
                  missileButton: currentPositions.missileButton || { x: 95, y: 75 },
                  miniMap: currentPositions.miniMap || { x: 95, y: 5 },
                  freeLookButton: currentPositions.freeLookButton || { x: 95, y: 85 },
                  sizes: {
                    attitudeIndicator: currentSizes.attitudeIndicator?.scale ? { scale: currentSizes.attitudeIndicator.scale } : {},
                    joystick: currentSizes.joystick?.scale ? { scale: currentSizes.joystick.scale } : {},
                    speedController: currentSizes.speedController?.scale ? { scale: currentSizes.speedController.scale } : {},
                    missileButton: currentSizes.missileButton?.scale ? { scale: currentSizes.missileButton.scale } : {},
                    miniMap: currentSizes.miniMap?.scale ? { scale: currentSizes.miniMap.scale } : {},
                    freeLookButton: currentSizes.freeLookButton?.scale ? { scale: currentSizes.freeLookButton.scale } : {},
                  }
                };
                const updated = [...customPresets, newPreset];
                setCustomPresets(updated);
                localStorage.setItem('customHudPresets', JSON.stringify(updated));
                onHudPresetChange(newPresetName.trim());
                setNewPresetName('');
              }
            }}
            disabled={!newPresetName.trim()}
            style={{
              width: "100%",
              padding: "10px 16px",
              background: newPresetName.trim() ? "rgba(0, 255, 136, 0.3)" : "rgba(100,100,100,0.3)",
              border: "2px solid #00ff88",
              color: newPresetName.trim() ? "#00ff88" : "#888",
              fontSize: "clamp(12px, 3vw, 14px)",
              fontFamily: "monospace",
              fontWeight: "bold",
              borderRadius: 8,
              cursor: newPresetName.trim() ? "pointer" : "not-allowed",
              marginBottom: 20,
              transition: "all 0.2s ease"
            }}
          >
            SAVE CURRENT LAYOUT
          </button>

          {/* Custom Preset List */}
          {customPresets.map((preset) => (
            <div key={preset.name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid rgba(255,150,0,0.2)" }}>
              <label style={{ display: "flex", alignItems: "center", cursor: "pointer", flex: 1 }}>
                <input
                  type="radio"
                  name="hudPreset"
                  value={preset.name}
                  checked={hudPreset === preset.name}
                  onChange={() => onHudPresetChange(preset.name)}
                  style={{ marginRight: 10, width: 16, height: 16, accentColor: preset.color, cursor: "pointer" }}
                />
                <span style={{ color: hudPreset === preset.name ? preset.color : "#aaa", fontSize: 12, fontFamily: "monospace" }}>
                  {preset.name}
                </span>
              </label>
              <div style={{ display: "flex", gap: 4 }}>
                <button
                  onClick={() => setEditingPreset(preset)}
                  style={{
                    padding: "4px 8px",
                    background: "rgba(0,150,255,0.3)",
                    border: "1px solid #00aaff",
                    borderRadius: 4,
                    color: "#00aaff",
                    fontSize: 10,
                    fontFamily: "monospace",
                    cursor: "pointer"
                  }}
                >
                  EDIT
                </button>
                <button
                  onClick={() => {
                    const updated = customPresets.filter(p => p.name !== preset.name);
                    setCustomPresets(updated);
                    localStorage.setItem('customHudPresets', JSON.stringify(updated));
                    if (hudPreset === preset.name) onHudPresetChange('default');
                  }}
                  style={{
                    padding: "4px 8px",
                    background: "rgba(255,50,50,0.3)",
                    border: "1px solid #ff4444",
                    borderRadius: 4,
                    color: "#ff6666",
                    fontSize: 10,
                    fontFamily: "monospace",
                    cursor: "pointer"
                  }}
                >
                  DELETE
                </button>
              </div>
            </div>
          ))}
          {customPresets.length === 0 && (
            <div style={{ color: "#888", fontSize: 11, fontFamily: "monospace", textAlign: "center", padding: "10px 0" }}>
              No custom presets yet. Create one above!
            </div>
          )}

          {/* Edit Custom Preset Panel */}
          {editingPreset && (
            <div style={{ marginTop: 15, padding: "12px", background: "rgba(0, 100, 150, 0.2)", borderRadius: 8, border: "1px solid #00aaff" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <label style={{ color: "#00aaff", fontSize: 14, fontFamily: "monospace", fontWeight: "bold" }}>EDIT: {editingPreset.name}</label>
                <button onClick={() => setEditingPreset(null)} style={{ padding: "4px 8px", background: "rgba(255,100,0,0.3)", border: "1px solid #ff8800", borderRadius: 4, color: "#ffaa00", fontSize: 10, cursor: "pointer" }}>CLOSE</button>
              </div>

              {/* Global Settings */}
              <div style={{ marginBottom: 10, paddingBottom: 10, borderBottom: "1px solid rgba(0,150,200,0.3)" }}>
                <label style={{ color: "#00ff88", fontSize: 11, fontFamily: "monospace", display: "block", marginBottom: 5 }}>COLOR</label>
                <input
                  type="color"
                  value={editingPreset.color}
                  onChange={(e) => {
                    const updated = customPresets.map(p => p.name === editingPreset.name ? { ...p, color: e.target.value } : p);
                    setCustomPresets(updated);
                    localStorage.setItem('customHudPresets', JSON.stringify(updated));
                    setEditingPreset({ ...editingPreset, color: e.target.value });
                  }}
                  style={{ width: "100%", height: 30, cursor: "pointer", border: "1px solid #00ff88", borderRadius: 4 }}
                />
              </div>

              {/* Element Settings */}
              {[
                { key: 'speed', label: 'SPEED', defaultPos: { x: 5, y: 5 } },
                { key: 'altitude', label: 'ALTITUDE', defaultPos: { x: 85, y: 5 } },
                { key: 'heading', label: 'HEADING', defaultPos: { x: 5, y: 10 } },
                { key: 'health', label: 'HEALTH', defaultPos: { x: 5, y: 85 } },
                { key: 'attitude', label: 'ATTITUDE', defaultPos: { x: 50, y: 50 } },
                { key: 'missileMsg', label: 'MISSILE MSG', defaultPos: { x: 50, y: 40 } },
              ].map(el => {
                const showKey = `show${el.key.charAt(0).toUpperCase() + el.key.slice(1)}`;
                const posKey = el.key;
                const settings = editingPreset[posKey] || { x: el.defaultPos.x, y: el.defaultPos.y, size: 14 };
                return (
                  <div key={el.key} style={{ marginBottom: 8, padding: "6px", background: "rgba(0,0,0,0.3)", borderRadius: 4 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                      <label style={{ color: "#00aaff", fontSize: 11, fontFamily: "monospace", display: "flex", alignItems: "center" }}>
                        <input
                          type="checkbox"
                          checked={editingPreset[showKey] !== false}
                          onChange={(e) => {
                            const updated = customPresets.map(p => p.name === editingPreset.name ? { ...p, [showKey]: e.target.checked } : p);
                            setCustomPresets(updated);
                            localStorage.setItem('customHudPresets', JSON.stringify(updated));
                            setEditingPreset({ ...editingPreset, [showKey]: e.target.checked });
                          }}
                          style={{ marginRight: 6, accentColor: "#00ff88" }}
                        />
                        {el.label}
                      </label>
                    </div>
                    {editingPreset[showKey] !== false && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <div style={{ flex: "0 0 45%" }}>
                          <label style={{ color: "#888", fontSize: 9, fontFamily: "monospace" }}>X (%)</label>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={settings.x}
                            onChange={(e) => {
                              const newSettings = { ...settings, x: parseInt(e.target.value) };
                              const updated = customPresets.map(p => p.name === editingPreset.name ? { ...p, [posKey]: newSettings } : p);
                              setCustomPresets(updated);
                              localStorage.setItem('customHudPresets', JSON.stringify(updated));
                              setEditingPreset({ ...editingPreset, [posKey]: newSettings });
                            }}
                            style={{ width: "100%", accentColor: "#00ff88" }}
                          />
                          <span style={{ color: "#aaa", fontSize: 9, fontFamily: "monospace" }}>{settings.x}%</span>
                        </div>
                        <div style={{ flex: "0 0 45%" }}>
                          <label style={{ color: "#888", fontSize: 9, fontFamily: "monospace" }}>Y (%)</label>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={settings.y}
                            onChange={(e) => {
                              const newSettings = { ...settings, y: parseInt(e.target.value) };
                              const updated = customPresets.map(p => p.name === editingPreset.name ? { ...p, [posKey]: newSettings } : p);
                              setCustomPresets(updated);
                              localStorage.setItem('customHudPresets', JSON.stringify(updated));
                              setEditingPreset({ ...editingPreset, [posKey]: newSettings });
                            }}
                            style={{ width: "100%", accentColor: "#00ff88" }}
                          />
                          <span style={{ color: "#aaa", fontSize: 9, fontFamily: "monospace" }}>{settings.y}%</span>
                        </div>
                        <div style={{ flex: "0 0 100%" }}>
                          <label style={{ color: "#888", fontSize: 9, fontFamily: "monospace" }}>SIZE</label>
                          <input
                            type="range"
                            min="8"
                            max="32"
                            value={settings.size || 14}
                            onChange={(e) => {
                              const newSettings = { ...settings, size: parseInt(e.target.value) };
                              const updated = customPresets.map(p => p.name === editingPreset.name ? { ...p, [posKey]: newSettings } : p);
                              setCustomPresets(updated);
                              localStorage.setItem('customHudPresets', JSON.stringify(updated));
                              setEditingPreset({ ...editingPreset, [posKey]: newSettings });
                            }}
                            style={{ width: "100%", accentColor: "#00ff88" }}
                          />
                          <span style={{ color: "#aaa", fontSize: 9, fontFamily: "monospace" }}>{settings.size || 14}px</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Reset to Defaults Button */}
        <button
          onClick={() => onJoystickSettingsChange({ deadzone: 0.15, sensitivity: 1, invertX: false, invertY: false })}
          style={{
            width: "100%",
            padding: "12px 16px",
            background: "rgba(255, 100, 0, 0.3)",
            border: "2px solid #ff8800",
            color: "#ffaa00",
            fontSize: "clamp(12px, 3vw, 14px)",
            fontFamily: "monospace",
            fontWeight: "bold",
            borderRadius: 8,
            cursor: "pointer",
            marginBottom: 12,
            transition: "all 0.2s ease",
            boxShadow: "0 0 10px rgba(255, 100, 0, 0.3)",
            minHeight: "44px"
          }}
          onMouseEnter={(e) => {
            e.target.style.boxShadow = "0 0 20px rgba(255, 150, 0, 0.6)";
            e.target.style.background = "rgba(255, 150, 0, 0.4)";
          }}
          onMouseLeave={(e) => {
            e.target.style.boxShadow = "0 0 10px rgba(255, 100, 0, 0.3)";
            e.target.style.background = "rgba(255, 100, 0, 0.3)";
          }}
        >
          RESET
        </button>

        {/* Close Button */}
        <button
          onClick={onClose}
          style={{
            width: "100%",
            padding: "12px 16px",
            background: "rgba(0, 200, 255, 0.3)",
            border: "2px solid #00aaff",
            color: "#00aaff",
            fontSize: "clamp(12px, 3vw, 14px)",
            fontFamily: "monospace",
            fontWeight: "bold",
            borderRadius: 8,
            cursor: "pointer",
            transition: "all 0.2s ease",
            boxShadow: "0 0 10px rgba(0, 150, 255, 0.3)",
            minHeight: "44px"
          }}
          onMouseEnter={(e) => {
            e.target.style.boxShadow = "0 0 20px rgba(0, 200, 255, 0.6)";
            e.target.style.background = "rgba(0, 200, 255, 0.5)";
          }}
          onMouseLeave={(e) => {
            e.target.style.boxShadow = "0 0 10px rgba(0, 150, 255, 0.3)";
            e.target.style.background = "rgba(0, 200, 255, 0.3)";
          }}
        >
          CLOSE
        </button>
      </div>
    </div>
  );
}

/* ================== SLIDING MENU ================== */
function SlidingMenu({ isOpen, onToggle, onSettingsClick, hudEditMode, onHudEditToggle }) {
  return (
    <>
      {/* Hamburger Menu Toggle Button */}
      <button
        onClick={onToggle}
        style={{
          position: "fixed",
          top: 20,
          left: 0,
          width: 50,
          height: 50,
          borderRadius: 8,
          background: "rgba(0, 150, 255, 0.3)",
          border: "2px solid #00aaff",
          color: "#00aaff",
          fontSize: 24,
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 0 15px rgba(0, 150, 255, 0.5)",
          transition: "all 0.2s ease",
          zIndex: 10001,
          flexDirection: "column",
          gap: "6px"
        }}
        onMouseEnter={(e) => {
          e.target.style.boxShadow = "0 0 25px rgba(0, 200, 255, 0.8)";
          e.target.style.background = "rgba(0, 180, 255, 0.5)";
        }}
        onMouseLeave={(e) => {
          e.target.style.boxShadow = "0 0 15px rgba(0, 150, 255, 0.5)";
          e.target.style.background = "rgba(0, 150, 255, 0.3)";
        }}
      >
        <span style={{ width: 24, height: 2, background: "#00aaff", display: "block", transform: isOpen ? "rotate(45deg) translateY(8px)" : "none", transition: "all 0.3s ease" }} />
        <span style={{ width: 24, height: 2, background: "#00aaff", display: "block", opacity: isOpen ? 0 : 1, transition: "all 0.3s ease" }} />
        <span style={{ width: 24, height: 2, background: "#00aaff", display: "block", transform: isOpen ? "rotate(-45deg) translateY(-8px)" : "none", transition: "all 0.3s ease" }} />
      </button>

      {/* Sliding Menu Panel */}
      <div
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          width: "280px",
          height: "100vh",
          background: "linear-gradient(135deg, #0a1428 0%, #1a0a28 100%)",
          border: "2px solid #00aaff",
          boxShadow: isOpen ? "-10px 0 40px rgba(0, 150, 255, 0.4)" : "none",
          transform: isOpen ? "translateX(0)" : "translateX(100%)",
          transition: "transform 0.3s ease, box-shadow 0.3s ease",
          zIndex: 10000,
          overflow: "auto",
          padding: "20px",
          paddingTop: "80px"
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
          {/* Settings Menu Item */}
          <button
            onClick={() => {
              onSettingsClick();
              onToggle();
            }}
            style={{
              padding: "15px 20px",
              background: "rgba(0, 200, 255, 0.2)",
              border: "2px solid #00aaff",
              color: "#00ffaa",
              fontSize: 16,
              fontFamily: "monospace",
              fontWeight: "bold",
              borderRadius: 8,
              cursor: "pointer",
              transition: "all 0.2s ease",
              boxShadow: "0 0 10px rgba(0, 150, 255, 0.3)",
              display: "flex",
              alignItems: "center",
              gap: "10px"
            }}
            onMouseEnter={(e) => {
              e.target.style.background = "rgba(0, 200, 255, 0.4)";
              e.target.style.boxShadow = "0 0 20px rgba(0, 200, 255, 0.6)";
            }}
            onMouseLeave={(e) => {
              e.target.style.background = "rgba(0, 200, 255, 0.2)";
              e.target.style.boxShadow = "0 0 10px rgba(0, 150, 255, 0.3)";
            }}
          >
            <span style={{ fontSize: 20 }}>⚙️</span>
            <span>SETTINGS</span>
          </button>

          {/* HUD Editor Button */}
          <button
            onClick={() => {
              onHudEditToggle();
              onToggle();
            }}
            style={{
              padding: "15px 20px",
              background: hudEditMode ? "rgba(0, 255, 100, 0.3)" : "rgba(255, 200, 80, 0.12)",
              border: "2px solid #ffcc66",
              color: "#ffcc66",
              fontSize: 16,
              fontFamily: "monospace",
              fontWeight: "bold",
              borderRadius: 8,
              cursor: "pointer",
              transition: "all 0.2s ease",
              boxShadow: "0 0 10px rgba(255, 200, 100, 0.15)",
              display: "flex",
              alignItems: "center",
              gap: "10px"
            }}
            onMouseEnter={(e) => {
              e.target.style.background = "rgba(255, 220, 120, 0.16)";
              e.target.style.boxShadow = "0 0 20px rgba(255, 200, 100, 0.35)";
            }}
            onMouseLeave={(e) => {
              e.target.style.background = hudEditMode ? "rgba(0, 255, 100, 0.3)" : "rgba(255, 200, 80, 0.12)";
              e.target.style.boxShadow = "0 0 10px rgba(255, 200, 100, 0.15)";
            }}
          >
            <span style={{ fontSize: 18 }}>🛠️</span>
            <span>{hudEditMode ? "EXIT EDITOR" : "HUD EDITOR"}</span>
          </button>

          {/* Divider */}
          <div style={{ height: "1px", background: "rgba(0, 150, 255, 0.3)", margin: "10px 0" }} />

          {/* Info Menu Item */}

        </div>
      </div>

      {/* Overlay when menu is open */}
      {isOpen && (
        <div
          onClick={onToggle}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.5)",
            zIndex: 9999,
            pointerEvents: "auto"
          }}
        />
      )}
    </>
  );
}

/* ================== MISSILE LAUNCH BUTTON ================== */
function MissileButton({ onMissileClick, layout, disabled = false }) {
  const baseStyle = layout ? { position: "absolute", inset: 0, width: "100%", height: "100%" } : { position: "fixed", bottom: 150, right: 30 };
  
  return (
    <button
      onClick={disabled ? undefined : onMissileClick}
      disabled={disabled}
      style={{
        ...baseStyle,
        padding: "15px 24px",
        borderRadius: 8,
        background: disabled ? "rgba(100,100,100,0.3)" : "rgba(255, 100, 0, 0.3)",
        border: disabled ? "2px solid #666" : "2px solid #ff6600",
        color: disabled ? "#666" : "#ffaa00",
        fontSize: 16,
        fontFamily: "monospace",
        fontWeight: "bold",
        cursor: disabled ? "not-allowed" : "pointer",
        boxShadow: disabled ? "none" : "0 0 15px rgba(255, 100, 0, 0.5)",
        transition: "all 0.2s ease",
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        gap: "8px",
        whiteSpace: "nowrap",
        opacity: disabled ? 0.5 : 1
      }}
      onMouseEnter={(e) => {
        if (disabled) return;
        e.target.style.boxShadow = "0 0 25px rgba(255, 150, 0, 0.8)";
        e.target.style.background = "rgba(255, 150, 0, 0.5)";
      }}
      onMouseLeave={(e) => {
        if (disabled) return;
        e.target.style.boxShadow = "0 0 15px rgba(255, 100, 0, 0.5)";
        e.target.style.background = "rgba(255, 100, 0, 0.3)";
      }}
    >
      <span style={{ fontSize: 18 }}>🚀</span>
      <span>LAUNCH</span>
    </button>
  );
}


/* ================== APP ================== */
export default function App() {
  const [map, setMap] = useState(null);
  const [state, setState] = useState(null);
  const [joystickInput, setJoystickInput] = useState(null);
  const [speedDelta, setSpeedDelta] = useState(0);
  const [enemies, setEnemies] = useState([]);
  const [missiles, setMissiles] = useState([]);
  const [blasts, setBlasts] = useState([]);
  const [playerHealth, setPlayerHealth] = useState(5);
  const [lastMissileTime, setLastMissileTime] = useState(0);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [crashPosition, setCrashPosition] = useState(null);
  
  // Ref to track game over state for collision processor (avoids stale closure)
  const gameOverRef = useRef(false);
  
  // Collision queue - process after physics step to avoid WASM aliasing
  const collisionQueueRef = useRef([]);
  
  // Settings popup state
  const [showSettings, setShowSettings] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  
  // HUD Preset: 'default' = current, 'minimal', 'classic', 'modern', or custom
  const [hudPreset, setHudPreset] = useState('default');
  const [customPresets, setCustomPresets] = useState(() => {
    const saved = localStorage.getItem('customHudPresets');
    return saved ? JSON.parse(saved) : [];
  });
  
  // HUD Edit Mode - press H to toggle
  const [hudEditMode, setHudEditMode] = useState(false);
  const [selectedElement, setSelectedElement] = useState(null);
  const [useButtonControls, setUseButtonControls] = useState(() => {
    const saved = localStorage.getItem('useButtonControls');
    return saved ? JSON.parse(saved) : false;
  });
  const [hudPositions, setHudPositions] = useState(() => {
    const saved = localStorage.getItem('hudPositions');
    return saved ? JSON.parse(saved) : {
      // HUD Text Elements
      speed: { x: 9.19, y: 24.44 },
      altitude: { x: 10.97, y: 19.91 },
      heading: { x: 7.83, y: 30.06 },
      health: { x: 52.14, y: 82.92 },
      missile: { x: 95, y: 95 },
      // UI Components
      joystick: { x: 100.68, y: 101.75 },
      speedController: { x: -1.61, y: 105.66 },
      missileButton: { x: 87.81, y: 100.03 },
      tuningGaugePitch: { x: 35, y: 95 },
      tuningGaugeRoll: { x: 29.65, y: 77.52 },
      tuningGaugeDamp: { x: 67.34, y: 74.94 },
      tuningGaugeSens: { x: 72.38, y: 93.71 },
      miniMap: { x: 99.57, y: -1.04 },
      attitudeIndicator: { x: 50, y: 50 },
      freeLookButton: { x: 95, y: 85 },
    };
  });

  const handlePositionChange = (id, pos) => {
    const newPos = { ...hudPositions, [id]: pos };
    setHudPositions(newPos);
    localStorage.setItem('hudPositions', JSON.stringify(newPos));
  };

  const [hudSizes, setHudSizes] = useState(() => {
    const saved = localStorage.getItem('hudSizes');
    return saved ? JSON.parse(saved) : {};
  });

  const handleSizeChange = (id, size) => {
    const newSizes = { ...hudSizes, [id]: size };
    setHudSizes(newSizes);
    localStorage.setItem('hudSizes', JSON.stringify(newSizes));
  };

  // Apply preset positions when preset changes
  useEffect(() => {
    const selectedPreset = customPresets.find(p => p.name === hudPreset);
    if (selectedPreset) {
      // Apply custom preset positions
      const newPositions = {
        speed: selectedPreset.speed || hudPositions.speed,
        altitude: selectedPreset.altitude || hudPositions.altitude,
        heading: selectedPreset.heading || hudPositions.heading,
        health: selectedPreset.health || hudPositions.health,
        missile: selectedPreset.missile || hudPositions.missile,
        attitudeIndicator: selectedPreset.attitude || hudPositions.attitudeIndicator,
        joystick: selectedPreset.joystick || hudPositions.joystick,
        speedController: selectedPreset.speedController || hudPositions.speedController,
        missileButton: selectedPreset.missileButton || hudPositions.missileButton,
        miniMap: selectedPreset.miniMap || hudPositions.miniMap,
      };
      setHudPositions(newPositions);
      
      // Apply custom preset sizes
      if (selectedPreset.sizes) {
        setHudSizes(prev => ({ ...prev, ...selectedPreset.sizes }));
      }
    }
  }, [hudPreset, customPresets]);

  const resetAllPositions = () => {
    const defaultPos = {
      speed: { x: 9.19, y: 24.44 },
      altitude: { x: 10.97, y: 19.91 },
      heading: { x: 7.83, y: 30.06 },
      health: { x: 52.14, y: 82.92 },
      missile: { x: 95, y: 95 },
      joystick: { x: 100.68, y: 101.75 },
      speedController: { x: -1.61, y: 105.66 },
      missileButton: { x: 87.81, y: 100.03 },
      tuningGaugePitch: { x: 35, y: 95 },
      tuningGaugeRoll: { x: 29.65, y: 77.52 },
      tuningGaugeDamp: { x: 67.34, y: 74.94 },
      tuningGaugeSens: { x: 72.38, y: 93.71 },
      miniMap: { x: 99.57, y: -1.04 },
      attitudeIndicator: { x: 50, y: 50 },
    };
    setHudPositions(defaultPos);
    localStorage.setItem('hudPositions', JSON.stringify(defaultPos));
  };

  const resetAllSizes = () => {
    const defaultSizes = {
      attitudeIndicator: { scale: 56 },
      joystick: { scale: 96 },
      miniMap: { scale: 77 },
      speedController: { scale: 110 },
      missileButton: { scale: 87 },
    };
    setHudSizes(defaultSizes);
    localStorage.setItem('hudSizes', JSON.stringify(defaultSizes));
  };

  // Toggle HUD edit mode with 'H' key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'h' || e.key === 'H') {
        setHudEditMode(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  
  const [joystickSettings, setJoystickSettings] = useState({
    deadzone: 0.15,
    sensitivity: 1,
    invertX: false,
    invertY: false
  });

  // Free look mode for mobile
  const [freeLookActive, setFreeLookActive] = useState(false);
  const freeLookStart = useRef({ x: 0, y: 0 });
  const lastTouchPos = useRef({ x: 0, y: 0 });

  // Handle touch for free look
  useEffect(() => {
    if (!freeLookActive) return;

    const handleTouchMove = (e) => {
      if (e.touches.length > 0) {
        const touch = e.touches[0];
        const deltaX = touch.clientX - lastTouchPos.current.x;
        const deltaY = touch.clientY - lastTouchPos.current.y;
        lastTouchPos.current = { x: touch.clientX, y: touch.clientY };
        
        // Update free look via custom event
        window.dispatchEvent(new CustomEvent('freelookmove', { detail: { dx: deltaX, dy: deltaY } }));
      }
    };

    const handleTouchStart = (e) => {
      if (e.touches.length > 0) {
        lastTouchPos.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
    };

    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });

    return () => {
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchstart', handleTouchStart);
    };
  }, [freeLookActive]);

  const terrain = useTerrainGrid(map, 24);

  // Runtime tuning refs (passed into Jet) — defaults requested by user
  const stabilizePitchRef = useRef(0.5);
  const stabilizeRollRef = useRef(0.35);
  const dampAngularRef = useRef(1.25);
  const sensitivityRef = useRef(1.3);

  const [uiStabilizePitch, setUiStabilizePitch] = useState(stabilizePitchRef.current);
  const [uiStabilizeRoll, setUiStabilizeRoll] = useState(stabilizeRollRef.current);
  const [uiDampAngular, setUiDampAngular] = useState(dampAngularRef.current);
  const [uiSensitivity, setUiSensitivity] = useState(sensitivityRef.current);

  // Preload all models during loading screen
  useEffect(() => {
    const preloadModels = async () => {
      try {
        await Promise.all([
          useGLTF.preload("/Untitled.glb"),
          useGLTF.preload("/jet2.glb"),
          useGLTF.preload("/missile.glb"),
          useGLTF.preload("/smoke.glb"),
          useGLTF.preload("/fire.glb"),
        ]);
        console.log("✓ All models preloaded");
        setModelsLoaded(true);
      } catch (err) {
        console.error("Error preloading models:", err);
        setModelsLoaded(true); // Continue anyway
      }
    };
    preloadModels();
  }, []);

  useEffect(() => {
    if (map && !map._enemiesInitialized) {
      map._enemiesInitialized = true;
      const newEnemies = createEnemies(map, 3);
      console.log("✓ Enemies initialized:", newEnemies.length);
      setEnemies(newEnemies);
    }
  }, [map]);

  const handleCollision = useCallback((pos) => {
    // Push to queue instead of directly calling setGameOver (avoids WASM aliasing)
    collisionQueueRef.current.push({ pos, time: Date.now() });
  }, []);

  const handleMissile = useCallback((missileData) => {
    setMissiles(prev => [...prev, { ...missileData, refPos: missileData.pos.clone() }]);
    setLastMissileTime(Date.now());
  }, []);

  const handleSettingsClick = useCallback(() => {
    setShowSettings(true);
  }, []);

  const handleMissileClick = useCallback(() => {
    // Trigger missile launch by simulating key press
    const event = new KeyboardEvent('keydown', { code: 'KeyM' });
    window.dispatchEvent(event);
  }, []);

  return (
    <>
      {(!map || !modelsLoaded) && <LoadingScreen />}
      <Canvas 
        camera={{ fov: 100, far: 1000000, position: [0, 50, 100] }}
        gl={{ 
          powerPreference: "high-performance",
          antialias: true,
          alpha: false,
          stencil: false,
          depth: true
        }}
        dpr={[1, 1.5]}
        performance={{ min: 0.5 }}
      >
        <color attach="background" args={["#87ceeb"]} />
        <ambientLight intensity={0.6} />
        <directionalLight position={[200, 300, 100]} intensity={1.4} />
        <Suspense fallback={null}>
          <Physics gravity={[0, 0, 0]}>
            <CollisionQueueProcessor queueRef={collisionQueueRef} gameOverRef={gameOverRef} onGameOver={(pos) => {
              setCrashPosition(pos);
              setGameOver(true);
            }} />
            <Map onReady={setMap} onCollision={handleCollision} />
            <Jet 
              onState={setState} 
              terrain={terrain} 
              joystickInput={joystickInput} 
              speedDelta={speedDelta} 
              map={map} 
              onMissile={handleMissile} 
              enemies={enemies} 
              tuning={{ stabilizePitchRef, stabilizeRollRef, dampAngularRef, sensitivityRef }} 
              onCollision={handleCollision}
              freeLookActive={freeLookActive}
              visible={!gameOver}
            />
            <EnemyUpdater enemies={enemies} state={state} terrain={terrain} map={map} />
            <SpeedLines jetState={state} />
            <AimIndicator jetState={state} enemies={enemies} />
            {enemies.map(e => {
              const isLocked = missiles.some(m => m.lockedTarget && m.lockedTarget.id === e.id);
              return e.isActive && <Enemy3D key={e.id} enemy={e} terrain={terrain} isLocked={isLocked} />;
            })}
            {missiles.map((m, i) => (
              <Missile 
                key={i} 
                data={m} 
                onPositionUpdate={(pos) => {
                  setMissiles(prev => {
                    const updated = [...prev];
                    if (updated[i]) updated[i].pos = pos;
                    return updated;
                  });
                }}
                onEnd={(hitData) => {
                  // Remove missile
                  setMissiles(prev => prev.filter((_, idx) => idx !== i));
                  
                  // Create blast if hit
                  if (hitData?.hasHit) {
                    setBlasts(prev => [...prev, { pos: hitData.pos, createdAt: Date.now() }]);
                    
                    // Remove enemy if destroyed
                    if (hitData.target.health <= 0) {
                      setEnemies(prev => prev.map(e => 
                        e.id === hitData.target.id ? { ...e, isActive: false } : e
                      ));
                    }
                  }
                }} 
              />
            ))}
            {blasts.map((b, i) => {
              const age = (Date.now() - b.createdAt) / 1000;
              // Remove blasts older than 1.5 seconds
              if (age > 1.5) {
                setBlasts(prev => prev.filter((_, idx) => idx !== i));
                return null;
              }
              return <Blast key={i} pos={b.pos} />;
            })}
            {crashPosition && (
              <CrashFire position={crashPosition} />
            )}
          </Physics>
        </Suspense>
      </Canvas>

      {map && (
        <>
          <SlidingMenu isOpen={menuOpen} onToggle={() => setMenuOpen(!menuOpen)} onSettingsClick={handleSettingsClick} hudEditMode={hudEditMode} onHudEditToggle={() => setHudEditMode(!hudEditMode)} />
          {hudEditMode && (
            <button
              onClick={() => setHudEditMode(false)}
              style={{
                position: "fixed",
                top: 10,
                right: 10,
                zIndex: 10000,
                padding: "10px 20px",
                background: "rgba(255, 50, 50, 0.8)",
                border: "2px solid #ff4444",
                borderRadius: 8,
                color: "#fff",
                fontSize: 14,
                fontFamily: "monospace",
                fontWeight: "bold",
                cursor: "pointer",
                boxShadow: "0 0 15px rgba(255, 68, 68, 0.5)"
              }}
            >
              CLOSE EDITOR
            </button>
          )}
          <SettingsPopup isOpen={showSettings} onClose={() => setShowSettings(false)} joystickSettings={joystickSettings} onJoystickSettingsChange={setJoystickSettings} hudPreset={hudPreset} onHudPresetChange={setHudPreset} customPresets={customPresets} setCustomPresets={setCustomPresets} onResetHudPositions={resetAllPositions} onResetHudSizes={resetAllSizes} currentPositions={hudPositions} currentSizes={hudSizes} />
          {gameOver && (
            <div style={{ position: "fixed", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.85)", zIndex: 99999 }}>
              <div style={{ color: "#ff0000", fontSize: 64, fontFamily: "monospace", fontWeight: "bold", textShadow: "0 0 30px #ff0000", marginBottom: 20 }}>GAME OVER</div>
              <div style={{ color: "#ff4444", fontSize: 24, fontFamily: "monospace", marginBottom: 30 }}>You crashed into the terrain!</div>
              <button 
                onClick={() => window.location.reload()}
                style={{ padding: "15px 40px", fontSize: 20, fontFamily: "monospace", background: "#00ff88", color: "#000", border: "none", borderRadius: 8, cursor: "pointer", fontWeight: "bold" }}
              >
                RESTART
              </button>
            </div>
          )}
          <DraggableComponent id="miniMap" position={hudPositions.miniMap || {x: 95, y: 5}} onPositionChange={handlePositionChange} editMode={hudEditMode} size={hudSizes.miniMap || {}} onSizeChange={handleSizeChange} isSelected={selectedElement === "miniMap"} onSelect={setSelectedElement}>
            <MiniMap state={state} terrain={terrain} enemies={enemies} missiles={missiles} />
          </DraggableComponent>
          <WarningSystem state={state} />
          <DraggableComponent id="joystick" position={hudPositions.joystick || {x: 8, y: 75}} onPositionChange={handlePositionChange} editMode={hudEditMode} size={hudSizes.joystick || {}} onSizeChange={handleSizeChange} isSelected={selectedElement === "joystick"} onSelect={setSelectedElement}>
            {useButtonControls ? (
              <ButtonControls onInput={setJoystickInput} disabled={hudEditMode} />
            ) : (
              <Joystick onJoystickMove={setJoystickInput} settings={joystickSettings} disabled={hudEditMode} />
            )}
          </DraggableComponent>
          <DraggableComponent id="speedController" position={hudPositions.speedController || {x: 5, y: 50}} onPositionChange={handlePositionChange} editMode={hudEditMode} size={hudSizes.speedController || {}} onSizeChange={handleSizeChange} isSelected={selectedElement === "speedController"} onSelect={setSelectedElement}>
            <SpeedController onSpeedChange={(speed) => setSpeedDelta(speed)} disabled={hudEditMode} />
          </DraggableComponent>
          <DraggableComponent id="missileButton" position={hudPositions.missileButton || {x: 95, y: 75}} onPositionChange={handlePositionChange} editMode={hudEditMode} size={hudSizes.missileButton || {}} onSizeChange={handleSizeChange} isSelected={selectedElement === "missileButton"} onSelect={setSelectedElement}>
            <MissileButton onMissileClick={handleMissileClick} disabled={hudEditMode} />
          </DraggableComponent>
          {/* Free Look Button for Mobile */}
          <DraggableComponent id="freeLookButton" position={hudPositions.freeLookButton || {x: 95, y: 85}} onPositionChange={handlePositionChange} editMode={hudEditMode} size={hudSizes.freeLookButton || {}} onSizeChange={handleSizeChange} isSelected={selectedElement === "freeLookButton"} onSelect={setSelectedElement}>
            <div
              onPointerDown={() => {
                if (hudEditMode) return;
                setFreeLookActive(true);
              }}
              onPointerUp={() => {
                if (hudEditMode) return;
                setFreeLookActive(false);
              }}
              onPointerLeave={() => {
                if (hudEditMode) return;
                setFreeLookActive(false);
              }}
              style={{
                width: 60,
                height: 60,
                borderRadius: "50%",
                background: hudEditMode ? "rgba(100, 100, 100, 0.3)" : (freeLookActive ? "rgba(0, 255, 136, 0.5)" : "rgba(0, 100, 255, 0.3)"),
                border: `3px solid ${hudEditMode ? "#666" : (freeLookActive ? "#00ff88" : "rgba(0, 150, 255, 0.8)")}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: hudEditMode ? "#666" : "#00aaff",
                fontSize: 24,
                cursor: hudEditMode ? "default" : "pointer",
                zIndex: 9998,
                touchAction: "none",
                opacity: hudEditMode ? 0.5 : 1,
                boxShadow: hudEditMode ? "none" : (freeLookActive ? "0 0 20px rgba(0, 255, 136, 0.6)" : "0 0 10px rgba(0, 150, 255, 0.4)"),
              }}
            >
              👁
            </div>
          </DraggableComponent>
          <DraggableComponent id="tuningGaugePitch" position={hudPositions.tuningGaugePitch || {x: 35, y: 95}} onPositionChange={handlePositionChange} editMode={hudEditMode} size={hudSizes.tuningGaugePitch || {}} onSizeChange={handleSizeChange} isSelected={selectedElement === "tuningGaugePitch"} onSelect={setSelectedElement}>
            <TuningGauge value={uiStabilizePitch} min={0} max={4} label="PITCH" color="#ff8800" onChange={(v) => { setUiStabilizePitch(v); stabilizePitchRef.current = v; }} disabled={hudEditMode} />
          </DraggableComponent>
          <DraggableComponent id="tuningGaugeRoll" position={hudPositions.tuningGaugeRoll || {x: 45, y: 95}} onPositionChange={handlePositionChange} editMode={hudEditMode} size={hudSizes.tuningGaugeRoll || {}} onSizeChange={handleSizeChange} isSelected={selectedElement === "tuningGaugeRoll"} onSelect={setSelectedElement}>
            <TuningGauge value={uiStabilizeRoll} min={0} max={4} label="ROLL" color="#00ff88" onChange={(v) => { setUiStabilizeRoll(v); stabilizeRollRef.current = v; }} disabled={hudEditMode} />
          </DraggableComponent>
          <DraggableComponent id="tuningGaugeDamp" position={hudPositions.tuningGaugeDamp || {x: 55, y: 95}} onPositionChange={handlePositionChange} editMode={hudEditMode} size={hudSizes.tuningGaugeDamp || {}} onSizeChange={handleSizeChange} isSelected={selectedElement === "tuningGaugeDamp"} onSelect={setSelectedElement}>
            <TuningGauge value={uiDampAngular} min={0} max={6} label="DAMP" color="#ff00ff" onChange={(v) => { setUiDampAngular(v); dampAngularRef.current = v; }} disabled={hudEditMode} />
          </DraggableComponent>
          <DraggableComponent id="tuningGaugeSens" position={hudPositions.tuningGaugeSens || {x: 65, y: 95}} onPositionChange={handlePositionChange} editMode={hudEditMode} size={hudSizes.tuningGaugeSens || {}} onSizeChange={handleSizeChange} isSelected={selectedElement === "tuningGaugeSens"} onSelect={setSelectedElement}>
            <TuningGauge value={uiSensitivity} min={0.2} max={3} label="SENS" color="#00aaff" onChange={(v) => { setUiSensitivity(v); sensitivityRef.current = v; }} disabled={hudEditMode} />
          </DraggableComponent>
          <HUD state={state} playerHealth={playerHealth} lastMissileTime={lastMissileTime} preset={hudPreset} customPresets={customPresets} editMode={hudEditMode} hudPositions={hudPositions} onHudPositionChange={handlePositionChange} hudSizes={hudSizes} onHudSizeChange={handleSizeChange} selectedElement={selectedElement} onSelectElement={setSelectedElement} />
          {hudEditMode && selectedElement && (
            <SizeSlider 
              selectedElement={selectedElement} 
              hudSizes={hudSizes} 
              onSizeChange={handleSizeChange}
              onClose={() => setSelectedElement(null)}
              elementPosition={hudPositions[selectedElement]}
            />
          )}
          {hudEditMode && selectedElement === "joystick" && (
            <div style={{
              position: "fixed",
              top: 100,
              right: 10,
              zIndex: 10000,
              background: "rgba(0, 0, 0, 0.95)",
              border: "2px solid #00ff88",
              borderRadius: 12,
              padding: "15px",
              boxShadow: "0 0 20px rgba(0, 255, 136, 0.4)"
            }}>
              <div style={{ color: "#00ff88", fontFamily: "monospace", fontSize: 12, marginBottom: 10, fontWeight: "bold" }}>
                CONTROL TYPE
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  onClick={() => { setUseButtonControls(false); localStorage.setItem('useButtonControls', 'false'); }}
                  style={{
                    padding: "8px 12px",
                    background: !useButtonControls ? "rgba(0, 255, 136, 0.3)" : "rgba(100, 100, 100, 0.3)",
                    border: "1px solid #00ff88",
                    borderRadius: 6,
                    color: !useButtonControls ? "#00ff88" : "#888",
                    fontSize: 11,
                    fontFamily: "monospace",
                    cursor: "pointer"
                  }}
                >
                  JOYSTICK
                </button>
                <button
                  onClick={() => { setUseButtonControls(true); localStorage.setItem('useButtonControls', 'true'); }}
                  style={{
                    padding: "8px 12px",
                    background: useButtonControls ? "rgba(0, 255, 136, 0.3)" : "rgba(100, 100, 100, 0.3)",
                    border: "1px solid #00ff88",
                    borderRadius: 6,
                    color: useButtonControls ? "#00ff88" : "#888",
                    fontSize: 11,
                    fontFamily: "monospace",
                    cursor: "pointer"
                  }}
                >
                  BUTTONS
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}



/* ================== ADDITIONAL COMPONENTS (unchanged) ================== */

function SpeedController({ onSpeedChange, layout, disabled = false }) {
  const speedControlRef = useRef();
  const thumbRef = useRef();
  const activePointerRef = useRef(null); // Track pointer ID for multi-touch
  const [thumbPosY, setThumbPosY] = useState(0);
  const [speedPercent, setSpeedPercent] = useState(0);
  const [displayValue, setDisplayValue] = useState(0);
  const lastSpeedValueRef = useRef(0);

  const updateSpeed = useCallback((clientY) => {
    if (!speedControlRef.current || activePointerRef.current === null) return;
    const rect = speedControlRef.current.getBoundingClientRect();
    const trackHeight = 120;
    const deltaY = (clientY - rect.top - rect.height / 2) / (trackHeight / 2);
    let normalizedY = Math.max(-1, Math.min(1, deltaY));
    if (Math.abs(normalizedY) < 0.05) normalizedY = 0;
    const speedValue = Math.round(((normalizedY + 1) / 2) * 1800);
    const newThumbPos = normalizedY * (trackHeight / 2);
    setThumbPosY(newThumbPos);
    setSpeedPercent((normalizedY + 1) / 2);
    setDisplayValue(speedValue);
    onSpeedChange(speedValue);
    lastSpeedValueRef.current = speedValue;
  }, [onSpeedChange]);

  const baseStyle = layout ? { position: "absolute", inset: 0, width: "100%", height: "100%" } : { position: "fixed", bottom: 30, left: 30, width: 90, height: 220 };

  const handlePointerDown = useCallback((e) => { 
    if (disabled) return;
    activePointerRef.current = e.pointerId; 
    updateSpeed(e.clientY); 
  }, [updateSpeed, disabled]);
  
  const handlePointerMove = useCallback((e) => { 
    if (activePointerRef.current !== e.pointerId || !speedControlRef.current) return; 
    const rect = speedControlRef.current.getBoundingClientRect(); 
    const isWithinBounds = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom; 
    if (!isWithinBounds) { 
      activePointerRef.current = null; 
      return; 
    } 
    updateSpeed(e.clientY); 
  }, [updateSpeed]);
  
  const handlePointerUp = useCallback((e) => { 
    if (activePointerRef.current !== e.pointerId) return; 
    activePointerRef.current = null; 
    // Keep the current speed value - don't reset to 0
    // Only reset the visual UI positioning
  }, []);

  useEffect(() => { 
    // Optimized: Passive event listeners with multi-touch support
    window.addEventListener("pointermove", handlePointerMove, { passive: true }); 
    window.addEventListener("pointerup", handlePointerUp, { passive: true }); 
    window.addEventListener("pointercancel", handlePointerUp, { passive: true }); 
    return () => { 
      window.removeEventListener("pointermove", handlePointerMove); 
      window.removeEventListener("pointerup", handlePointerUp); 
      window.removeEventListener("pointercancel", handlePointerUp); 
    }; 
  }, [handlePointerMove, handlePointerUp]);

  const isActive = Math.abs(speedPercent) > 0.05;
  const fillHeight = Math.max(0, (speedPercent + 1) / 2 * 120);
  const glowColor = `rgba(255, ${100 + Math.abs(speedPercent) * 155}, 0, ${0.5 + Math.abs(speedPercent) * 0.5})`;

  return (
    <div ref={speedControlRef} onPointerDown={handlePointerDown} style={{ ...baseStyle, borderRadius: 12, background: "rgba(20, 20, 20, 0.7)", border: `3px solid ${disabled ? "#666" : glowColor}`, boxShadow: disabled ? "none" : `0 0 25px ${glowColor}, inset 0 0 15px rgba(0,0,0,0.5)`, zIndex: 9998, cursor: disabled ? "not-allowed" : (activePointerRef.current !== null ? "grabbing" : "grab"), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-start", padding: "8px 0", userSelect: "none", touchAction: "none", WebkitTouchCallout: "none", opacity: disabled ? 0.5 : 1 }}>
      <div style={{ color: "#ff8800", fontSize: 9, fontWeight: "bold", fontFamily: "monospace", textShadow: "0 0 10px #ff8800", letterSpacing: 1, marginBottom: 4 }}>THROTTLE</div>
      <div style={{ color: displayValue > 0 ? "#44ff44" : displayValue < 0 ? "#ff4444" : "#ffff88", fontSize: 11, fontWeight: "bold", fontFamily: "monospace", textShadow: "0 0 8px currentColor", height: 16, minWidth: 40, textAlign: "center", marginBottom: 4 }}>{displayValue > 0 ? "+" : ""}{displayValue}</div>
      <div style={{ position: "relative", width: 6, height: 120, background: "linear-gradient(to top, #44ff44, #ffff44, #ff4444)", borderRadius: 3, opacity: 0.3, border: "1px solid rgba(255,255,255,0.2)", overflow: "hidden" }}>
        <div style={{ position: "absolute", bottom: 0, width: "100%", height: `${fillHeight}px`, background: "linear-gradient(to top, #44ff44, #ffff44, #ff4444)", opacity: 0.7, transition: isActive ? "none" : "all 0.1s ease-out" }} />
      </div>
      <div ref={thumbRef} style={{ position: "absolute", width: 70, height: 26, background: `linear-gradient(135deg, #ff8800 0%, #ffaa44 100%)`, border: "2px solid #ffff00", borderRadius: 6, boxShadow: `0 0 20px rgba(255,136,0,${0.7 + Math.abs(speedPercent) * 0.3}), inset 0 2px 8px rgba(255,255,255,0.3)`, pointerEvents: "none", transform: `translateY(${thumbPosY}px)`, transition: isActive ? "none" : "all 0.15s ease-out", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: "bold", fontSize: 12, color: "#000", textShadow: "0 0 3px #fff", fontFamily: "monospace", top: "50%", left: "50%", marginLeft: "-35px", marginTop: "-13px" }}>{speedPercent > 0.1 ? "▲" : speedPercent < -0.1 ? "▼" : "◆"}</div>
    </div>
  );
}

/* ================== MINIMAP ================== */
function MiniMap({ state, terrain, enemies, missiles }) {
  if (!state || !terrain) return null;
  const size = 180;
  const { grid, resolution, box } = terrain;

  return (
    <div style={{ position: "fixed", top: 16, right: 16, width: size, height: size, borderRadius: 12, overflow: "hidden", border: "2px solid #00ff88", background: "#001400", boxShadow: "0 0 20px rgba(0,255,150,0.35)", zIndex: 9999 }}>
      {grid.map((p, i) => {
        const mapX = ((p.worldX - box.min.x) / (box.max.x - box.min.x)) * size;
        const mapZ = ((p.worldZ - box.min.z) / (box.max.z - box.min.z)) * size;
        const cellSize = size / resolution;
        return <div key={i} style={{ position: "absolute", left: mapX, top: mapZ, width: cellSize + 1, height: cellSize + 1, background: terrainColorByHeight(normalizeHeight(p.y, box.min.y, box.max.y)) }} />;
      })}

      {missiles && missiles.map((missile, idx) => {
        if (!missile.pos) return null;
        return <div key={`missile-${idx}`} style={{ position: "absolute", left: `${((missile.pos.x - box.min.x) / (box.max.x - box.min.x)) * size - 3}px`, top: `${((missile.pos.z - box.min.z) / (box.max.z - box.min.z)) * size - 3}px`, width: 6, height: 6, background: "#ffff00", borderRadius: "50%", boxShadow: "0 0 6px #ffff00" }} />;
      })}

      {enemies && enemies.map((enemy, idx) => {
        if (!enemy.isActive) return null;
        return <div key={idx} style={{ position: "absolute", left: `${((enemy.pos.x - box.min.x) / (box.max.x - box.min.x)) * size - 5}px`, top: `${((enemy.pos.z - box.min.z) / (box.max.z - box.min.z)) * size - 5}px`, width: 10, height: 10, background: enemy.health <= 1 ? "#ff3300" : "#ffaa00", borderRadius: "50%", boxShadow: `0 0 8px ${enemy.health <= 1 ? "#ff0000" : "#ff8800"}` }} />;
      })}

      <div style={{ position: "absolute", left: `${((state.pos.x - box.min.x) / (box.max.x - box.min.x)) * size - 8}px`, top: `${((state.pos.z - box.min.z) / (box.max.z - box.min.z)) * size - 8}px`, width: 16, height: 16, transform: `rotate(${-state.heading}rad)`, clipPath: "polygon(50% 0%, 100% 75%, 65% 75%, 65% 100%, 35% 100%, 35% 75%, 0% 75%)", background: "#00ffff", boxShadow: "0 0 15px #00ffff, 0 0 25px #0088ff" }} />
    </div>
  );
}

/* ================== ENEMY 3D ================== */
function Enemy3D({ enemy, terrain, isLocked }) {
  const { scene } = useGLTF("/jet2.glb");
  const modelRef = useRef();
  const lockRingRef = useRef();
  const lockTime = useRef(0);

  useEffect(() => {
    if (modelRef.current && scene) {
      modelRef.current.clear();
      scene.traverse((o) => { if (o.isMesh) { const cloned = o.clone(); cloned.castShadow = true; cloned.receiveShadow = true; modelRef.current.add(cloned); } });
    }
  }, [scene]);

  useFrame((_, dt) => {
    if (isLocked) {
      lockTime.current += dt;
      if (lockRingRef.current) {
        // Rotating lock indicator
        lockRingRef.current.rotation.z += dt * 3;
        
        // Pulsing effect
        const pulse = 1 + Math.sin(lockTime.current * 6) * 0.15;
        lockRingRef.current.scale.set(pulse, pulse, pulse);
      }
    } else {
      lockTime.current = 0;
    }
  });

  const rotationY = enemy.velocity.length() > 0 ? Math.atan2(enemy.velocity.x, enemy.velocity.z) : enemy.heading;

  return (
    <group position={[enemy.pos.x, enemy.pos.y, enemy.pos.z]} rotation={[0, rotationY, 0]} scale={1}>
      <group ref={modelRef} />
      <mesh position={[0, 50, 0]} scale={[enemy.health / 2, 2, 2]}>
        <boxGeometry args={[20, 4, 4]} />
        <meshBasicMaterial color={enemy.health <= 1 ? "#ff0000" : "#00ff00"} />
      </mesh>

      {/* Lock animation indicator - red when missile is targeting */}
      {isLocked && (
        <>
          {/* Main lock ring - rotating */}
          <mesh ref={lockRingRef} position={[0, 60, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[45, 3, 8, 32]} />
            <meshBasicMaterial color="#ff0000" />
          </mesh>

          {/* Lock crosshairs */}
          <lineSegments position={[0, 60, 0]}>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" count={4} itemSize={3} array={new Float32Array([
                -50, 0, 0,
                50, 0, 0,
                0, -50, 0,
                0, 50, 0
              ])} />
            </bufferGeometry>
            <lineBasicMaterial color="#ff0000" linewidth={2} />
          </lineSegments>

          {/* Pulsing warning sphere */}
          <mesh position={[0, 60, 0]} scale={1.3}>
            <sphereGeometry args={[40, 16, 16]} />
            <meshBasicMaterial color="#ff0000" transparent opacity={0.15} />
          </mesh>
        </>
      )}
    </group>
  );
}
