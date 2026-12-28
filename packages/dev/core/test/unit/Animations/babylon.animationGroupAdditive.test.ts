import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Animation, AnimationGroup } from "core/Animations";
import { NullEngine } from "core/Engines";
import { Vector3 } from "core/Maths";
import { TransformNode } from "core/Meshes";
import { Scene } from "core/scene";

describe("AnimationGroup.MakeAnimationAdditive", () => {
    let engine: NullEngine;
    let scene: Scene;

    beforeEach(() => {
        engine = new NullEngine();
        scene = new Scene(engine);
    });

    afterEach(() => {
        scene.dispose();
        engine.dispose();
    });

    it("applies clonedName to the cloned AnimationGroup in the positional overload", () => {
        const node = new TransformNode("node", scene);
        const anim = new Animation("anim", "position.x", 60, Animation.ANIMATIONTYPE_FLOAT);
        anim.setKeys([
            { frame: 0, value: 0 },
            { frame: 10, value: 1 },
        ]);

        const group = new AnimationGroup("walk", scene);
        group.addTargetedAnimation(anim, node);

        const cloned = AnimationGroup.MakeAnimationAdditive(group, 0, undefined, true, "walk_additive");

        expect(cloned).not.toBe(group);
        expect(cloned.name).toBe("walk_additive");
        expect(group.name).toBe("walk");
        expect(cloned.isAdditive).toBe(true);
    });

    it.each([
        ["the positional overload", (group: AnimationGroup) => AnimationGroup.MakeAnimationAdditive(group, 0, undefined, true)],
        ["the options", (group: AnimationGroup) => AnimationGroup.MakeAnimationAdditive(group, { cloneOriginalAnimationGroup: true, cloneOriginalAnimation: true })],
    ])("converts the keys of the clone and leaves the source as it was with %s", (_, makeAdditive) => {
        const node = new TransformNode("node", scene);
        const anim = new Animation("anim", "position", 60, Animation.ANIMATIONTYPE_VECTOR3);
        anim.setKeys([
            { frame: 0, value: new Vector3(1, 2, 3) },
            { frame: 10, value: new Vector3(4, 4, 4) },
        ]);
        const group = new AnimationGroup("walk", scene);
        group.addTargetedAnimation(anim, node);

        const cloned = makeAdditive(group);

        const getValues = (animationGroup: AnimationGroup) => animationGroup.targetedAnimations[0].animation.getKeys().map((key) => key.value.asArray());
        expect(getValues(cloned)).toEqual([
            [0, 0, 0],
            [3, 2, 1],
        ]);
        expect(getValues(group)).toEqual([
            [1, 2, 3],
            [4, 4, 4],
        ]);
    });

    it("converts only the keys of the range in a cloned animation", () => {
        const anim = new Animation("anim", "position.x", 60, Animation.ANIMATIONTYPE_FLOAT);
        anim.setKeys([
            { frame: 0, value: 1 },
            { frame: 10, value: 2 },
            { frame: 20, value: 4 },
        ]);

        const cloned = Animation.MakeAnimationAdditive(anim, { referenceFrame: 10, fromFrame: 10, toFrame: 20, cloneOriginalAnimation: true });

        expect(cloned.getKeys().map((key) => key.value)).toEqual([1, 0, 2]);
        expect(anim.getKeys().map((key) => key.value)).toEqual([1, 2, 4]);
    });

    it("handles fromFrame before the first key and toFrame after the last key", () => {
        const anim = new Animation("anim", "position.x", 60, Animation.ANIMATIONTYPE_FLOAT);
        anim.setKeys([
            { frame: 10, value: 1 },
            { frame: 30, value: 3 },
        ]);

        const clonedBoth = Animation.MakeAnimationAdditive(anim, { referenceFrame: 10, fromFrame: 0, toFrame: 40, cloneOriginalAnimation: true });

        expect(clonedBoth.getKeys().map((key) => ({ frame: key.frame, value: key.value }))).toEqual([
            { frame: 10, value: 0 },
            { frame: 30, value: 2 },
        ]);

        const clonedAfter = Animation.MakeAnimationAdditive(anim, { referenceFrame: 10, fromFrame: 10, toFrame: 40, cloneOriginalAnimation: true });

        expect(clonedAfter.getKeys().map((key) => ({ frame: key.frame, value: key.value }))).toEqual([
            { frame: 10, value: 0 },
            { frame: 30, value: 2 },
        ]);
    });

    it("includes the last key when fromFrame inserts a new key and toFrame equals the last key frame", () => {
        const anim = new Animation("anim", "position.x", 60, Animation.ANIMATIONTYPE_FLOAT);
        anim.setKeys([
            { frame: 0, value: 1 },
            { frame: 20, value: 3 },
        ]);

        const cloned = Animation.MakeAnimationAdditive(anim, { referenceFrame: 0, fromFrame: 10, toFrame: 20, cloneOriginalAnimation: true });

        expect(cloned.getKeys().map((key) => ({ frame: key.frame, value: key.value }))).toEqual([
            { frame: 0, value: 1 },
            { frame: 10, value: 1 },
            { frame: 20, value: 2 },
        ]);

        const clipped = Animation.MakeAnimationAdditive(anim, { referenceFrame: 0, fromFrame: 10, toFrame: 20, cloneOriginalAnimation: true, clipKeys: true });

        expect(clipped.getKeys().map((key) => ({ frame: key.frame, value: key.value }))).toEqual([
            { frame: 0, value: 1 },
            { frame: 10, value: 2 },
        ]);
    });

    it("does not mutate keys for disjoint, inverted, or NaN frame ranges and drops clipped empty tracks", () => {
        const makeAnim = () => {
            const anim = new Animation("anim", "position.x", 60, Animation.ANIMATIONTYPE_FLOAT);
            anim.setKeys([
                { frame: 10, value: 10 },
                { frame: 30, value: 30 },
            ]);
            return anim;
        };

        const beforeRange = Animation.MakeAnimationAdditive(makeAnim(), { referenceFrame: 10, fromFrame: 0, toFrame: 5 });
        expect(beforeRange.getKeys().map((key) => ({ frame: key.frame, value: key.value }))).toEqual([
            { frame: 10, value: 10 },
            { frame: 30, value: 30 },
        ]);

        const afterRange = Animation.MakeAnimationAdditive(makeAnim(), { referenceFrame: 10, fromFrame: 40, toFrame: 50 });
        expect(afterRange.getKeys().map((key) => ({ frame: key.frame, value: key.value }))).toEqual([
            { frame: 10, value: 10 },
            { frame: 30, value: 30 },
        ]);

        const inverted = Animation.MakeAnimationAdditive(makeAnim(), { referenceFrame: 10, fromFrame: 25, toFrame: 15 });
        expect(inverted.getKeys().map((key) => ({ frame: key.frame, value: key.value }))).toEqual([
            { frame: 10, value: 10 },
            { frame: 30, value: 30 },
        ]);

        const nanRange = Animation.MakeAnimationAdditive(makeAnim(), { referenceFrame: 10, fromFrame: Number.NaN, toFrame: 20 });
        expect(nanRange.getKeys().map((key) => ({ frame: key.frame, value: key.value }))).toEqual([
            { frame: 10, value: 10 },
            { frame: 30, value: 30 },
        ]);

        const invertedClipped = Animation.MakeAnimationAdditive(makeAnim(), { referenceFrame: 10, fromFrame: 25, toFrame: 15, clipKeys: true });
        expect(invertedClipped.getKeys()).toEqual([]);

        const nodeA = new TransformNode("nodeA", scene);
        const nodeB = new TransformNode("nodeB", scene);
        const animA = new Animation("animA", "position.x", 60, Animation.ANIMATIONTYPE_FLOAT);
        animA.setKeys([
            { frame: 0, value: 1 },
            { frame: 30, value: 4 },
        ]);
        const animB = new Animation("animB", "position.x", 60, Animation.ANIMATIONTYPE_FLOAT);
        animB.setKeys([
            { frame: 25, value: 25 },
            { frame: 40, value: 40 },
        ]);
        const group = new AnimationGroup("staggered", scene);
        group.addTargetedAnimation(animA, nodeA);
        group.addTargetedAnimation(animB, nodeB);

        const additiveGroup = AnimationGroup.MakeAnimationAdditive(group, {
            referenceFrame: 0,
            fromFrame: 5,
            toFrame: 15,
            clipKeys: true,
            cloneOriginalAnimationGroup: true,
            cloneOriginalAnimation: true,
        });

        expect(additiveGroup.targetedAnimations).toHaveLength(1);
        expect(additiveGroup.targetedAnimations[0].animation.name).toBe("animA");
        expect(additiveGroup.from).toBe(0);
        expect(additiveGroup.to).toBe(10);
    });
});
