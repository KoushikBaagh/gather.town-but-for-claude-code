import Phaser from 'phaser';
import { useEffect, useRef } from 'react';
import { useOffice } from '../store';
import { OfficeScene, VIEW_H, VIEW_W } from './OfficeScene';

export default function GameCanvas() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scene = new OfficeScene();
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: ref.current!,
      backgroundColor: '#5c94fc',
      pixelArt: true,
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: VIEW_W,
        height: VIEW_H,
      },
      physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 } } },
      scene,
    });
    scene.setDevs(Object.values(useOffice.getState().devs));
    const unsub = useOffice.subscribe((s) => scene.setDevs(Object.values(s.devs)));
    return () => {
      unsub();
      game.destroy(true);
    };
  }, []);

  return <div ref={ref} className="w-full h-full" />;
}
