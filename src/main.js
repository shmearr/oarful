import Phaser from 'phaser';
import { RaceScene } from './scenes/RaceScene.js';
import './ui/styles.css';

const config = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: 960,
  height: 540,
  backgroundColor: '#8ecae6',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  scene: [RaceScene]
};

new Phaser.Game(config);
