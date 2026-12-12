import { HitFeel } from './HitFeel.mjs';

class FlashPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  constructor(game) {
    super({
      game,
      renderTarget: true,
      fragShader: `
        precision mediump float;
        uniform sampler2D uMainSampler;
        uniform float strength;
        varying vec2 outTexCoord;
        void main() {
          vec4 sprite = texture2D(uMainSampler, outTexCoord);
          gl_FragColor = vec4(mix(sprite.rgb, vec3(sprite.a), strength), sprite.a);
        }
      `,
    });
    this.started = -Infinity;
  }
  onPreRender() {
    this.set1f('strength', Math.max(0, 1 - (performance.now() - this.started) / 150));
  }
}

const webgl = Boolean(document.createElement('canvas').getContext('webgl'));
document.querySelector('#canvas-notice').hidden = webgl;

new Phaser.Game({
  type: webgl ? Phaser.WEBGL : Phaser.CANVAS,
  parent: 'game',
  width: 480,
  height: 270,
  pixelArt: true,
  backgroundColor: '#181721',
  physics: { default: 'arcade' },
  scene: {
    preload() {
      this.load.image('chest', '../assets/props/chest-wood/icon.png');
      this.load.audio('hit', '../assets/sfx/wav/sword-hit.wav');
    },
    create() {
      const spark = this.make.graphics({ add: false });
      spark.fillStyle(0xffd456).fillRect(0, 0, 4, 4).generateTexture('spark', 4, 4);
      spark.destroy();
      if (webgl) this.renderer.pipelines.addPostPipeline('packFlash', FlashPipeline);
      const world = this.add.container();
      const target = this.physics.add.sprite(240, 184, 'chest').setOrigin(.5, 1);
      if (webgl) target.setPostPipeline('packFlash');
      world.add(target);
      const hit = new HitFeel(this, world, target, 'spark');
      this.input.on('pointerdown', () => {
        target.setPosition(240, 184);
        hit.impact(new Phaser.Math.Vector2(1, 0), new Phaser.Math.Vector2(240, 150));
        if (webgl) target.getPostPipeline('packFlash').started = performance.now();
        this.sound.play('hit');
      });
    },
  },
});
