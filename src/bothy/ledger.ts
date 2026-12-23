// The page of the bothy book that turns when something has been written in it. The book itself is
// built with the room, on the stool by the fire.
import { DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { smooth } from './kit.ts';
import { BOOK } from './room.ts';

const SECS = 0.9;

export class Ledger {
  group = new Group();
  face = new Vector3().setFromMatrixPosition(BOOK);
  private leaf: Mesh<PlaneGeometry>;
  private left = 0;

  constructor() {
    this.leaf = new Mesh(
      new PlaneGeometry(0.31, 0.41, 6, 1).rotateX(-Math.PI / 2).translate(0.155, 0, 0),
      new MeshStandardMaterial({ color: 0xf3e6c4, roughness: 1, side: DoubleSide })
    );
    this.leaf.position.y = 0.055;
    this.leaf.visible = false;
    this.group.applyMatrix4(BOOK);
    this.group.add(this.leaf);
  }

  turn(): void {
    this.left = SECS;
  }
  update(dt: number): void {
    this.left = Math.max(0, this.left - dt);
    this.leaf.visible = this.left > 0;
    if (this.leaf.visible) this.leaf.rotation.z = smooth(SECS, 0, this.left) * Math.PI;
  }
}
