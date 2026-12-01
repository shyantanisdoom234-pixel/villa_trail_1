"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Edges, Environment, useGLTF } from "@react-three/drei";
import * as THREE from "three";

/*
  NAMING RULE (important, for the Blender model too):
    Floor1_Living_Room, Floor1_Kitchen, Floor2_Master_Bedroom ...  -> rooms
    Exterior_Pool, Exterior_Garden ...                            -> always visible
  The viewer finds, shows/hides and flies to parts purely by these names.
*/

const FLOORS = [
  { id: "all", label: "Whole villa" },
  { id: "Floor1", label: "Ground floor" },
  { id: "Floor2", label: "First floor" },
];

const ROOM_RE = /^Floor\d_/;
const pretty = (n) => n.replace(ROOM_RE, "").replace(/_/g, " ");

// Placeholder villa so the viewer works before the real GLB exists
const PLACEHOLDER = [
  { name: "Floor1_Living_Room", pos: [-4, 1.5, 0], size: [8, 3, 10], color: "#d9d4c7" },
  { name: "Floor1_Kitchen", pos: [4, 1.5, -2.5], size: [8, 3, 5], color: "#cfd8d2" },
  { name: "Floor1_Guest_Bedroom", pos: [4, 1.5, 2.5], size: [8, 3, 5], color: "#d8cfd2" },
  { name: "Floor2_Master_Bedroom", pos: [-4, 4.7, 0], size: [8, 3, 10], color: "#d9d4c7" },
  { name: "Floor2_Bedroom_2", pos: [4, 4.7, -2.5], size: [8, 3, 5], color: "#cfd8d2" },
  { name: "Floor2_Bedroom_3", pos: [4, 4.7, 2.5], size: [8, 3, 5], color: "#d8cfd2" },
];

function PlaceholderVilla({ onPick }) {
  return (
    <group>
      {PLACEHOLDER.map((r) => (
        <mesh
          key={r.name}
          name={r.name}
          position={r.pos}
          onClick={(e) => {
            if (!e.object.visible) return;
            e.stopPropagation();
            onPick(r.name);
          }}
        >
          <boxGeometry args={r.size} />
          <meshStandardMaterial color={r.color} transparent opacity={0.9} />
          <Edges color="#3b3a36" />
        </mesh>
      ))}
      <mesh name="Exterior_Ground" position={[0, -0.05, 0]}>
        <boxGeometry args={[40, 0.1, 30]} />
        <meshStandardMaterial color="#9bae86" />
      </mesh>
      <mesh name="Exterior_Pool" position={[13, 0.02, 0]}>
        <boxGeometry args={[4, 0.06, 8]} />
        <meshStandardMaterial color="#5aa9c9" />
      </mesh>
    </group>
  );
}

function roomNameOf(obj) {
  while (obj) {
    if (ROOM_RE.test(obj.name)) return obj.name;
    obj = obj.parent;
  }
  return null;
}

function GlbVilla({ url, onPick }) {
  const { scene } = useGLTF(url);
  return (
    <primitive
      object={scene}
      onClick={(e) => {
        const n = roomNameOf(e.object);
        if (!n) return;
        e.stopPropagation();
        onPick(n);
      }}
    />
  );
}

function Villa({ modelUrl, floor, rootRef, onPick, onRooms }) {
  // list rooms once the model is mounted
  useEffect(() => {
    const names = [];
    rootRef.current.traverse((o) => {
      if (ROOM_RE.test(o.name) && !names.includes(o.name)) names.push(o.name);
    });
    onRooms(names);
  }, [modelUrl]);

  // show/hide floors by name
  useEffect(() => {
    rootRef.current.traverse((o) => {
      const m = o.name.match(/^(Floor\d)/);
      if (m) o.visible = floor === "all" || floor === m[1];
    });
  }, [floor, modelUrl]);

  return (
    <group ref={rootRef}>
      {modelUrl ? <GlbVilla url={modelUrl} onPick={onPick} /> : <PlaceholderVilla onPick={onPick} />}
    </group>
  );
}

function CameraRig({ goal, controls }) {
  useFrame((state) => {
    const g = goal.current;
    const c = controls.current;
    if (!g || !c) return;
    state.camera.position.lerp(g.position, 0.06);
    c.target.lerp(g.target, 0.06);
    c.update();
    if (state.camera.position.distanceTo(g.position) < 0.05) goal.current = null;
  });
  return null;
}

const overview = () => ({
  position: new THREE.Vector3(20, 13, 20),
  target: new THREE.Vector3(0, 3, 0),
});

export default function VillaViewer({ modelUrl = null }) {
  const [floor, setFloor] = useState("all");
  const [room, setRoom] = useState(null);
  const [rooms, setRooms] = useState([]);
  const controls = useRef();
  const rootRef = useRef();
  const goal = useRef(null);

  const chooseFloor = (id) => {
    setFloor(id);
    setRoom(null);
    goal.current = overview();
  };

  const flyTo = (name) => {
    const obj = rootRef.current?.getObjectByName(name);
    if (!obj) return;
    setFloor(name.match(/^Floor\d/)[0]);
    setRoom(name);
    const center = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
    goal.current = {
      target: center,
      position: center.clone().add(new THREE.Vector3(5, 4, 6)),
    };
  };

  const visibleRooms = rooms.filter((r) => floor === "all" || r.startsWith(floor));

  return (
    <div className="relative h-[100dvh] w-full bg-stone-100 text-stone-900">
      <Canvas camera={{ position: [20, 13, 20], fov: 40 }}>
        <ambientLight intensity={0.7} />
        <directionalLight position={[10, 20, 10]} intensity={1.1} />
        <Environment preset="city" />
        <Suspense fallback={null}>
          <Villa
            modelUrl={modelUrl}
            floor={floor}
            rootRef={rootRef}
            onPick={flyTo}
            onRooms={setRooms}
          />
        </Suspense>
        <OrbitControls
          ref={controls}
          makeDefault
          maxPolarAngle={Math.PI / 2.05}
          minDistance={3}
          maxDistance={45}
          onStart={() => (goal.current = null)}
        />
        <CameraRig goal={goal} controls={controls} />
      </Canvas>

      <aside className="absolute left-3 top-3 w-60 max-w-[calc(100%-1.5rem)] rounded-lg bg-white/90 p-3 shadow backdrop-blur">
        <h1 className="mb-2 text-base font-semibold">Villa 001</h1>
        <div className="flex flex-col gap-1">
          {FLOORS.map((f) => (
            <button
              key={f.id}
              onClick={() => chooseFloor(f.id)}
              className={`rounded px-3 py-2 text-left text-sm focus-visible:outline focus-visible:outline-2 ${
                floor === f.id ? "bg-emerald-800 text-white" : "hover:bg-stone-200"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <p className="mb-1 mt-3 text-xs text-stone-500">Rooms</p>
        <div className="flex max-h-48 flex-col gap-1 overflow-y-auto">
          {visibleRooms.map((r) => (
            <button
              key={r}
              onClick={() => flyTo(r)}
              className={`rounded px-3 py-1.5 text-left text-sm focus-visible:outline focus-visible:outline-2 ${
                room === r ? "bg-stone-800 text-white" : "hover:bg-stone-200"
              }`}
            >
              {pretty(r)}
            </button>
          ))}
        </div>
      </aside>

      <button
        onClick={() => chooseFloor("all")}
        className="absolute bottom-4 right-4 rounded-lg bg-white/90 px-4 py-2 text-sm shadow hover:bg-white"
      >
        Reset view
      </button>
    </div>
  );
}