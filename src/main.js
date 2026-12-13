import Phaser from 'phaser';
import { inject } from '@vercel/analytics';
import { RaceScene } from './scenes/RaceScene.js';
import './ui/styles.css';

inject();

const config = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: 960,
  height: 540,
  backgroundColor: '#0b3954',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  scene: [RaceScene]
};

new Phaser.Game(config);
