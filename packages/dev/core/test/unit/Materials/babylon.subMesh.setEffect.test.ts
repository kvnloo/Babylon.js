import "core/Shaders/default.vertex";
import "core/Shaders/default.fragment";
import { NullEngine } from "core/Engines/nullEngine";
import { Scene } from "core/scene";
import { Vector3 } from "core/Maths/math.vector";
import { FreeCamera } from "core/Cameras/freeCamera";
import { HemisphericLight } from "core/Lights/hemisphericLight";
import { StandardMaterial } from "core/Materials/standardMaterial";
import { MeshBuilder } from "core/Meshes/meshBuilder";
import { type AbstractMesh } from "core/Meshes/abstractMesh";
import { type Effect } from "core/Materials/effect";

// SubMesh.setEffect gives back the reference it held on the effect it replaces, so that a material that recompiles when its defines
// change does not leave the replaced effect in the engine's compiled effects (#19130)
describe("SubMesh.setEffect", () => {
    let engine: NullEngine;
    let scene: Scene;

    beforeEach(() => {
        engine = new NullEngine({ renderWidth: 64, renderHeight: 64, textureSize: 64, deterministicLockstep: false, lockstepMaxSteps: 1 });
        scene = new Scene(engine);
        new FreeCamera("camera", new Vector3(0, 0, -5), scene);
        new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
    });

    afterEach(() => {
        scene.dispose();
        engine.dispose();
    });

    const cachedEffects = () => Object.values((engine as any)._compiledEffects as { [key: string]: Effect });

    const makeReady = async (material: StandardMaterial, mesh: AbstractMesh) => {
        for (let i = 0; i < 100; i++) {
            // a material that was checked during the current render is not checked again
            scene.incrementRenderId();
            if (material.isReadyForSubMesh(mesh, mesh.subMeshes[0])) {
                return mesh.subMeshes[0].effect!;
            }
            await new Promise((resolve) => setTimeout(resolve, 0));
        }
        throw new Error("the material is not ready");
    };

    // turning the lighting off changes the defines of the material, so the next isReadyForSubMesh compiles another effect
    const changeDefines = (material: StandardMaterial) => {
        material.disableLighting = true;
    };

    it("releases the effect a material replaces when its defines change", async () => {
        const mesh = MeshBuilder.CreateBox("box", {}, scene);
        const material = new StandardMaterial("material", scene);
        mesh.material = material;

        const first = await makeReady(material, mesh);
        expect(first._refCount).toBe(1);

        changeDefines(material);
        const second = await makeReady(material, mesh);

        expect(second).not.toBe(first);
        expect(first.isDisposed).toBe(true);
        expect(cachedEffects()).not.toContain(first);
        expect(second.isDisposed).toBe(false);
        expect(second._refCount).toBe(1);

        scene.dispose();
        expect(second.isDisposed).toBe(true);
        expect(cachedEffects()).toEqual([]);
    });

    it("keeps a replaced effect another sub mesh still uses", async () => {
        const first = MeshBuilder.CreateBox("first", {}, scene);
        const second = MeshBuilder.CreateBox("second", {}, scene);
        const material = new StandardMaterial("material", scene);
        first.material = material;
        second.material = material;

        const shared = await makeReady(material, first);
        expect(await makeReady(material, second)).toBe(shared);
        expect(shared._refCount).toBe(2);

        changeDefines(material);
        const replacement = await makeReady(material, first);

        expect(replacement).not.toBe(shared);
        expect(shared.isDisposed).toBe(false);
        expect(shared._refCount).toBe(1);
        expect(second.subMeshes[0].effect).toBe(shared);
        expect(cachedEffects()).toContain(shared);
    });

    it("does not release the effect when it is set again or unset", async () => {
        const mesh = MeshBuilder.CreateBox("box", {}, scene);
        const material = new StandardMaterial("material", scene);
        mesh.material = material;
        const effect = await makeReady(material, mesh);
        const subMesh = mesh.subMeshes[0];

        subMesh.setEffect(effect);
        expect(effect._refCount).toBe(1);
        subMesh.setEffect(null);
        expect(effect._refCount).toBe(1);
        expect(effect.isDisposed).toBe(false);
    });
});
