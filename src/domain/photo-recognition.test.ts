import { describe, expect, it } from 'vitest';
import { createPhotoCatalogEntry, extractPhotoFeatures, classifyPhoto, photoObjectKinds } from './photo-recognition';
import { placeCatalogEntry } from './catalog';
import { createProjectFromTemplate } from './project-templates';

function imageWithRectangle() {
  const width = 30;
  const height = 24;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index++) {
    pixels.set([255, 255, 255, 255], index * 4);
  }
  for (let y = 4; y < 20; y++) {
    for (let x = 5; x < 19; x++) pixels.set([160, 80, 40, 255], (y * width + x) * 4);
  }
  return { width, height, pixels };
}

describe('photo recognition', () => {
  it('extracts the foreground box, proportions and color palette from image pixels', () => {
    const image = imageWithRectangle();
    const features = extractPhotoFeatures(image.width, image.height, image.pixels);

    expect(features.bounds).toEqual({ x: 5, y: 4, width: 14, height: 16 });
    expect(features.ar).toBeCloseTo(14 / 16);
    expect(features.fill).toBe(1);
    expect(features.pal[0].c).toBe('#a05028');
  });

  it('keeps all 40 v43 types, respects category filters and returns at most six ranked suggestions', () => {
    const image = imageWithRectangle();
    const features = extractPhotoFeatures(image.width, image.height, image.pixels);

    expect(photoObjectKinds).toHaveLength(40);
    expect(classifyPhoto(features)).toHaveLength(6);
    expect(classifyPhoto(features, 'deco').map(item => item.kind)).toEqual(['rug', 'plant', 'lamp']);
  });

  it('builds a catalog placement with source elevation, adjustable dimensions and a validated color', () => {
    const image = imageWithRectangle();
    const features = extractPhotoFeatures(image.width, image.height, image.pixels);
    const entry = createPhotoCatalogEntry('basin', features, 1, 0.5, 'Раковина у окна', '#A05028');

    expect(entry).toMatchObject({
      category: 'bathroom',
      itemKind: 'basin',
      label: 'Раковина у окна',
      width: 0.875,
      depth: 0.5,
      height: 1,
      elevation: 0.82,
      color: '#A05028',
    });
  });

  it('places a detected object into the project with its elevation and selected color', () => {
    const image = imageWithRectangle();
    const features = extractPhotoFeatures(image.width, image.height, image.pixels);
    const entry = createPhotoCatalogEntry('basin', features, 1, 0.5, 'Раковина', '#A05028');
    const project = createProjectFromTemplate('blank');
    const result = placeCatalogEntry(project.floors[0], project.circuits, entry, { x: 4, y: 3 });

    expect(result.error).toBeNull();
    const placed = result.floor.items[0];
    expect(placed).toMatchObject({ kind: 'basin', label: 'Раковина', color: '#A05028', z0: 0.82 });
    expect(placed.z1).toBeCloseTo(1.82);
  });

  it('uses the full image when foreground/background contrast is too low', () => {
    const pixels = new Uint8ClampedArray(12 * 10 * 4);
    for (let index = 0; index < 12 * 10; index++) pixels.set([240, 240, 240, 255], index * 4);

    expect(extractPhotoFeatures(12, 10, pixels).bounds).toEqual({ x: 0, y: 0, width: 12, height: 10 });
    expect(() => extractPhotoFeatures(2, 10, new Uint8ClampedArray(80))).toThrow(RangeError);
  });
});
