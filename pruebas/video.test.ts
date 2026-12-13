import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import sharp from "sharp";
import { aClip, capturar, fpsPara } from "../src/servidor/video.ts";

const tmp = mkdtempSync(path.join(os.tmpdir(), "prueba-"));
after(() => rmSync(tmp, { recursive: true, force: true }));

test("el clip de una escena parte cuando la escena ya empezó", async () => {
  // Rojo hasta el segundo 3,2 y azul después.
  const video = path.join(tmp, "v.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=red:s=180x320:r=30:d=3.2", "-f", "lavfi", "-i", "color=blue:s=180x320:r=30:d=2.8",
    "-filter_complex", "[0][1]concat=n=2", "-pix_fmt", "yuv420p", video]);
  const c = await capturar(video, 1);
  assert.equal(c.total, 12);
  assert.equal(c.hojas.length, 1);
  const { data, info } = await sharp(c.hojas[0]).raw().toBuffer({ resolveWithObject: true });
  const azul = (n: number) => {
    const x = (n % 5) * 300 + 150, y = Math.floor(n / 5) * (info.height / 3) + info.height / 6, i = (Math.floor(y) * info.width + x) * info.channels;
    return data[i + 2]! > data[i]!;
  };
  const primera = Array.from({ length: c.total }, (_, n) => n).find(azul)!;
  const clip = aClip(1, primera, c.total - 1, [c])!;
  assert.ok(clip.inicio >= 3.2 && clip.inicio < 3.8, `parte en ${clip.inicio}`);
  assert.ok(clip.fin <= 6.05);
});

test("las referencias a capturas que no existen quedan sin clip", () => {
  const m = [{ fps: 2, total: 10 }];
  assert.equal(aClip(null, 1, 2, m), null);
  assert.equal(aClip(2, 1, 2, m), null);
  assert.equal(aClip(1, 5, 4, m), null);
  assert.equal(aClip(1, 5, 10, m), null);
  assert.deepEqual(aClip(1, 4, 4, m), { video: 1, inicio: 2.42, fin: 3.22 });
});

test("los videos largos usan menos capturas por segundo", () => {
  assert.equal(fpsPara(60), 2);
  assert.equal(fpsPara(400), 0.5);
});
