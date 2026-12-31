import * as THREE from 'three';
import JSZip from 'jszip';
import { OpenerProject } from '../types';
import { buildOpener3DModel } from './geometryBuilder';

// Helper to trigger browser download
export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Convert Mesh to array of vertices and triangles
function extractMeshData(mesh: THREE.Mesh): { vertices: [number, number, number][]; triangles: [number, number, number][] } {
  const geo = mesh.geometry.clone();
  geo.applyMatrix4(mesh.matrixWorld);

  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  const posAttr = nonIndexed.getAttribute('position');
  const vertices: [number, number, number][] = [];
  const triangles: [number, number, number][] = [];

  for (let i = 0; i < posAttr.count; i += 3) {
    const v1: [number, number, number] = [posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)];
    const v2: [number, number, number] = [posAttr.getX(i + 1), posAttr.getY(i + 1), posAttr.getZ(i + 1)];
    const v3: [number, number, number] = [posAttr.getX(i + 2), posAttr.getY(i + 2), posAttr.getZ(i + 2)];

    const idx = vertices.length;
    vertices.push(v1, v2, v3);
    triangles.push([idx, idx + 1, idx + 2]);
  }

  if (nonIndexed !== geo) nonIndexed.dispose();
  geo.dispose();

  return { vertices, triangles };
}

// Export multi-part color 3MF compatible with Bambu Studio, OrcaSlicer, PrusaSlicer
export async function exportTo3MF(project: OpenerProject): Promise<Blob> {
  const zip = new JSZip();
  const buildResult = buildOpener3DModel(project);
  buildResult.group.updateMatrixWorld(true);

  // 1. Content types
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>`;
  zip.file('[Content_Types].xml', contentTypes);

  // 2. Package relationships
  const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`;
  zip.file('_rels/.rels', rels);

  // 3. Build materials and meshes
  const materials: { id: number; name: string; color: string }[] = [];
  materials.push({ id: 1, name: 'Body Filament', color: project.body.bodyColor });

  if (project.art.hasArt) {
    project.art.layers.forEach((l, i) => {
      materials.push({ id: i + 2, name: l.name, color: l.color });
    });
  }

  const objectsXml: string[] = [];
  const buildItemsXml: string[] = [];
  let currentObjectId = 1;

  // Body mesh
  const bodyData = extractMeshData(buildResult.bodyMesh);
  if (bodyData.vertices.length > 0) {
    let verticesXml = bodyData.vertices.map(v => `<vertex x="${v[0].toFixed(3)}" y="${v[1].toFixed(3)}" z="${v[2].toFixed(3)}" />`).join('\n        ');
    let trianglesXml = bodyData.triangles.map(t => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}" />`).join('\n        ');

    objectsXml.push(`
    <object id="${currentObjectId}" pid="1" pindex="0" type="model" name="Corpo Abridor">
      <mesh>
        <vertices>
        ${verticesXml}
        </vertices>
        <triangles>
        ${trianglesXml}
        </triangles>
      </mesh>
    </object>`);

    buildItemsXml.push(`<item objectid="${currentObjectId}" />`);
    currentObjectId++;
  }

  // Keychain mesh
  if (buildResult.keychainMesh) {
    const kcData = extractMeshData(buildResult.keychainMesh);
    if (kcData.vertices.length > 0) {
      let verticesXml = kcData.vertices.map(v => `<vertex x="${v[0].toFixed(3)}" y="${v[1].toFixed(3)}" z="${v[2].toFixed(3)}" />`).join('\n        ');
      let trianglesXml = kcData.triangles.map(t => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}" />`).join('\n        ');

      objectsXml.push(`
    <object id="${currentObjectId}" pid="1" pindex="0" type="model" name="Argola Chaveiro">
      <mesh>
        <vertices>
        ${verticesXml}
        </vertices>
        <triangles>
        ${trianglesXml}
        </triangles>
      </mesh>
    </object>`);

      buildItemsXml.push(`<item objectid="${currentObjectId}" />`);
      currentObjectId++;
    }
  }

  // Art layer meshes
  if (project.art.hasArt) {
    buildResult.layerMeshes.forEach((layerItem, lIdx) => {
      const mesh = layerItem.mesh;
      const meshList: THREE.Mesh[] = [];
      if (mesh.isMesh) {
        meshList.push(mesh);
      } else {
        mesh.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) meshList.push(c as THREE.Mesh);
        });
      }

      meshList.forEach((subMesh, subIdx) => {
        const mData = extractMeshData(subMesh);
        if (mData.vertices.length > 0) {
          const matIndex = Math.min(lIdx + 1, materials.length - 1);
          let verticesXml = mData.vertices.map(v => `<vertex x="${v[0].toFixed(3)}" y="${v[1].toFixed(3)}" z="${v[2].toFixed(3)}" />`).join('\n        ');
          let trianglesXml = mData.triangles.map(t => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}" />`).join('\n        ');

          objectsXml.push(`
    <object id="${currentObjectId}" pid="1" pindex="${matIndex}" type="model" name="${layerItem.layer.name} Part ${subIdx + 1}">
      <mesh>
        <vertices>
        ${verticesXml}
        </vertices>
        <triangles>
        ${trianglesXml}
        </triangles>
      </mesh>
    </object>`);

          buildItemsXml.push(`<item objectid="${currentObjectId}" />`);
          currentObjectId++;
        }
      });
    });
  }

  // Format materials XML
  const baseMaterialsXml = materials.map(m => `<base name="${m.name}" displaycolor="${m.color}FF" />`).join('\n        ');

  const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="pt-BR" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02">
  <metadata name="Title">Abridor de Latas 3D - 16x23x4mm</metadata>
  <metadata name="Designer">AI Studio 3D Bottle Opener Generator</metadata>
  <resources>
    <basematerials id="1">
        ${baseMaterialsXml}
    </basematerials>
    ${objectsXml.join('\n')}
  </resources>
  <build>
    ${buildItemsXml.join('\n    ')}
  </build>
</model>`;

  zip.file('3D/3dmodel.model', modelXml);
  return await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.ms-package.3dmanufacturing-3dmodel+xml' });
}

// Export binary STL file from project
export function exportToSTL(project: OpenerProject): Blob {
  const buildResult = buildOpener3DModel(project);
  buildResult.group.updateMatrixWorld(true);

  const meshes: THREE.Mesh[] = [];
  buildResult.group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh && child.visible && !child.userData?.isHelper) {
      meshes.push(child as THREE.Mesh);
    }
  });

  return exportMeshesToSTL(meshes, 'Binary STL exported by Gerador de Abridor de Latas 3D');
}

// Generic binary STL exporter for any array of THREE.Mesh
export function exportMeshesToSTL(meshes: THREE.Mesh[], headerText: string = 'Binary STL exported by 3D Studio'): Blob {
  let totalTriangles = 0;
  const meshDataList = meshes.map(m => {
    const data = extractMeshData(m);
    totalTriangles += data.triangles.length;
    return data;
  });

  // Binary STL header: 80 bytes + 4 bytes triangle count + 50 bytes per triangle
  const bufferSize = 84 + totalTriangles * 50;
  const buffer = new ArrayBuffer(bufferSize);
  const dataView = new DataView(buffer);

  for (let i = 0; i < headerText.length && i < 80; i++) {
    dataView.setUint8(i, headerText.charCodeAt(i));
  }

  dataView.setUint32(80, totalTriangles, true);

  let offset = 84;
  for (const item of meshDataList) {
    for (const t of item.triangles) {
      const v1 = item.vertices[t[0]];
      const v2 = item.vertices[t[1]];
      const v3 = item.vertices[t[2]];

      // Normal vector (cross product)
      const ax = v2[0] - v1[0], ay = v2[1] - v1[1], az = v2[2] - v1[2];
      const bx = v3[0] - v1[0], by = v3[1] - v1[1], bz = v3[2] - v1[2];
      let nx = ay * bz - az * by;
      let ny = az * bx - ax * bz;
      let nz = ax * by - ay * bx;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (len > 0) { nx /= len; ny /= len; nz /= len; }

      // Normal
      dataView.setFloat32(offset, nx, true); offset += 4;
      dataView.setFloat32(offset, ny, true); offset += 4;
      dataView.setFloat32(offset, nz, true); offset += 4;

      // Vertices
      dataView.setFloat32(offset, v1[0], true); offset += 4;
      dataView.setFloat32(offset, v1[1], true); offset += 4;
      dataView.setFloat32(offset, v1[2], true); offset += 4;

      dataView.setFloat32(offset, v2[0], true); offset += 4;
      dataView.setFloat32(offset, v2[1], true); offset += 4;
      dataView.setFloat32(offset, v2[2], true); offset += 4;

      dataView.setFloat32(offset, v3[0], true); offset += 4;
      dataView.setFloat32(offset, v3[1], true); offset += 4;
      dataView.setFloat32(offset, v3[2], true); offset += 4;

      // Attribute byte count
      dataView.setUint16(offset, 0, true); offset += 2;
    }
  }

  return new Blob([buffer], { type: 'application/octet-stream' });
}

// Export meshes to OBJ text format
export function exportMeshesToOBJ(meshes: THREE.Mesh[], objectName: string = 'Model3D'): Blob {
  let objOutput = `# Wavefront OBJ exported by 3D Studio\n# Objects: ${meshes.length}\n`;
  let vertexOffset = 1;

  meshes.forEach((mesh, index) => {
    objOutput += `o ${mesh.name || `Object_${index + 1}`}\n`;
    const data = extractMeshData(mesh);

    for (const v of data.vertices) {
      objOutput += `v ${v[0].toFixed(4)} ${v[1].toFixed(4)} ${v[2].toFixed(4)}\n`;
    }

    for (const t of data.triangles) {
      const idx1 = t[0] + vertexOffset;
      const idx2 = t[1] + vertexOffset;
      const idx3 = t[2] + vertexOffset;
      objOutput += `f ${idx1} ${idx2} ${idx3}\n`;
    }

    vertexOffset += data.vertices.length;
  });

  return new Blob([objOutput], { type: 'text/plain' });
}
