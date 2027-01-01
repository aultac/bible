import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { QualityProfile } from "./types.ts";

export interface PostProcessingPipeline {
  readonly enabled: boolean;
  readonly render: () => void;
  readonly setSize: (width: number, height: number) => void;
  readonly dispose: () => void;
}

export function createPostProcessing(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  profile: QualityProfile
): PostProcessingPipeline {
  if (!profile.enablePostProcessing) {
    return {
      enabled: false,
      render: () => {
        renderer.render(scene, camera);
      },
      setSize: () => {},
      dispose: () => {}
    };
  }

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // High threshold reserves bloom for solar highlights & future sacred-fire reveal effects
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    0.18,
    0.45,
    1.05
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    enabled: true,
    render: () => {
      composer.render();
    },
    setSize: (w: number, h: number) => {
      composer.setSize(w, h);
    },
    dispose: () => {
      bloomPass.dispose();
      outputPass.dispose();
      composer.dispose();
    }
  };
}
