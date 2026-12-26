# Lições do complexo da pirâmide (BldgLgPyramid_A)

Erros que já aconteceram ao reconstruir os modelos do kit KitBash3D *Age of Egypt*, e a regra que evita cada um.
Leia antes de mexer em qualquer modelo do kit, e siga o checklist no fim antes de dizer que um modelo está pronto.

## 1. Medir o kit, não estimar pelas fotos

**O que aconteceu:**
- O complexo foi montado a olho, a partir de 3 vistas por ativo. Saiu com o terraço do lado de fora do muro, as
  escadas viradas para o deserto e o complexo espelhado.
- A entrada virou uma cúpula e as torres ficaram inclinadas dos dois lados, quando no kit a inclinação é só na face
  externa.

**Regra:**
- A planta e as posições vêm do próprio arquivo do kit. Use `pyr_plan.py` para as caixas de cada peça e o pé do muro,
  e `pyr_wall_top.py` para onde o muro fica em pé. Ambos estão em `tools/kitlab/` e gravam em `reference/kb3d/plan/`.
- As formas vêm das vistas ortográficas: frente, lado e topo, em `reference/kb3d/pyramid_detail/`. Meça em pixels,
  converta para metros pela escala da foto e só então modele.
- Escala do kit para a cena: **2,4×**.
- Conversão de eixos: o Blender é (x, y, z) com z para cima e a frente em −y. Na cena isso vira (−x, z, y). Isso é um
  **espelho em x**: o lado leste do kit, onde fica o terraço, é o −x da cena.
- Ao colocar na cena uma peça assimétrica, gire 180° (`yaw PI`) e confira contra a foto. Para peças simétricas em z,
  esse giro equivale ao espelho.

## 2. Comparar sempre no Kit Lab antes de aplicar

**O que aconteceu:**
- Ajustes feitos direto no jogo voltavam com defeitos que só o usuário via: muro flutuando, faces faltando, muro
  entrando no complexo.

**Regra:**
- Todo ajuste de modelo começa em `tools/kitlab/workbench.js`. Copie a função de `src/meshes.js` para lá e edite lá.
- Rode `npm run kitlab` e compare com a foto do kit em todas as vistas: Frente, Trás, Esquerda, Direita, **Topo** e as
  quatro de 3/4. Compare também o **Complexo inteiro**, não só a peça isolada.
- A barra de medidas (nosso × kit 2,4×) tem que ficar a menos de ~2 m em cada eixo, ou a diferença tem que estar
  explicada.
- Só depois da aprovação do usuário a função volta para `src/meshes.js`.

## 3. Nada pode flutuar: base enterrada

**O que aconteceu:**
- O muro começava exatamente em y = 0. Onde a areia afundava entre os vértices do terreno, aparecia uma fresta escura
  embaixo dele.

**Regra:**
- Toda peça apoiada no chão tem base que entra **pelo menos 2 m abaixo do nível do terreno**: rodapé, plinto ou
  sapata.
- O muro do kit tem rodapé inclinado (2,5 m para fora, 1,6 m de altura). Reproduza esse tipo de detalhe; ele também
  esconde a junção com a areia.

## 4. Faces: nenhuma peça aberta

**O que aconteceu:**
- `box(..., false)` foi usado em dezenas de peças. Esse `false` omite a face de baixo, e arquitraves, cornijas e
  balanços apareciam ocos vistos de baixo.
- Outras peças tinham bordas abertas:
  - o teto da entrada, aberto atrás;
  - as bocas dos potes;
  - as pontas das toras;
  - a flâmula do estandarte;
  - as faixas feitas com `lathe` de dois pontos, que são anéis sem tampa.

**Regra:**
- `box(...)` **sem** o último argumento. Use `false` só se a face de baixo estiver comprovadamente encostada em outra
  superfície, e escreva o porquê no comentário.
- `tube(...)` com tampa (sem `false`) quando a ponta pode ser vista. Faça a outra ponta começar dentro de outra peça.
- `lathe` de faixa ou anel: perfil fechado, de 4 pontos (dentro, fora, fora, dentro).
- Lajes e peças finas (`poly` dos dois lados): feche as bordas laterais.
- No Kit Lab, **"Faces faltando em magenta"** tem que dar zero em toda peça isolada, em todas as vistas.

## 5. Nunca duas faces no mesmo plano

**O que aconteceu:**
- O bloco do cais e o piso estavam no mesmo plano e piscavam (z-fighting).
- As faixas douradas tinham a base exatamente no topo do telhado.

**Regra:**
- Peça apoiada sobre outra: afaste pelo menos **2 cm** (base 0,02 acima do topo da de baixo), ou rebaixe a de baixo.

## 6. Um elemento por função, sem atravessar outro

**O que aconteceu:**
- O muro lateral continuava por dentro da baía do terraço e formava um "T" dentro do complexo.
- Os pilares subiam 3,6 m acima do muro; no kit quase não se destacam.

**Regra:**
- Cada trecho de muro termina onde o kit termina. Confira na vista **Topo** do Kit Lab, sobrepondo a foto
  (opacidade ~50%).
- Alturas de pilares, cornijas e coroamentos vêm da elevação do kit, nunca de um valor arbitrário.

## 7. Comentários `//` no meio de uma linha

**O que aconteceu (4 vezes):**
- Um comentário `//` inserido no meio de uma linha engoliu o resto dela: um `}`, um `else`, uma declaração do shader.
  A página do Kit Lab ou o WGSL quebravam.

**Regra:**
- Comentário no meio da linha usa `/* ... */`. Comentário `//` só no fim real da linha.
- Depois de editar, confira a sintaxe: `npm run kitlab:build`, depois `node --check` no script extraído da página
  (veja o teste no fim). Para o jogo: `node build.mjs --dev` e abrir sem erros de WGSL.

## 8. Testar o lugar certo

**O que aconteceu:**
- Câmeras de teste ficaram abaixo do chão (o terraço do complexo fica em y = 5) ou dentro de prédios. Isso gerou
  imagens inúteis e conclusões erradas.
- O `dev.html` foi apagado antes do benchmark, que então falhou.

**Regra:**
- Câmeras no complexo com y ≥ 7 (chão a 5 m + 2 m de olho). Para olhar algo de baixo, ponha a câmera no chão e
  aponte para cima.
- Servidor de testes (`serve.mjs`): no Windows, passe a raiz com barras invertidas (`'D:\VSCodetlantis'`). Com
  `D:/...` ele responde 404 para tudo e o teste falha com `requestAdapter` indefinido, que parece falta de WebGPU.
  Antes de concluir qualquer coisa sobre o navegador, confira `curl http://127.0.0.1:8123/dev.html` → 200.
- Benchmark: rode `node build.mjs --dev` antes. Se o resultado oscilar, faça um A/B (versão publicada × nova) na
  mesma máquina antes de concluir qualquer coisa.

## 9. Efeitos do shader presos a uma altura fixa: usar o chão do lugar

**O que aconteceu:**
- A areia acumulada no pé das paredes (`bank` em `sh_scene.js`) e a poeira no pé do granito usam uma altura de chão
  (`gy`) como referência.
- Ao corrigir o cais, deixei a altura do complexo (`FARPYR.y` = 5 m) valendo só numa faixa de |x| < 46 m. No resto
  do complexo valia a altura do chão da cidade (`LAND` = 10 m).
- Resultado: uma faixa de areia flutuando 5 m acima da base na pirâmide, nos muros e no terraço, e certa só num
  trecho. Confundi com reflexo do granito; o usuário viu que não era.

**Regra:**
- Todo efeito que depende de "altura acima do chão" (areia no pé, poeira, manchas de umidade, linha d'água) usa o
  chão **daquele lugar**: `FARPYR.y` em toda a margem do complexo (`p.z > FARPYR.zb - 60`), `LAND` na cidade. Nunca
  restringir por uma faixa de x ou z menor que a área onde há construções.
- Ao mudar o nível do terreno ou a área de um efeito, procurar **todos** os usos da mesma referência
  (`grep -n "LAND\|FARPYR.y" src/sh_scene.js`) e conferir cada um.
- Conferir de perto, na altura dos olhos, **em vários pontos do complexo** (frente, lados, baía do terraço, fundo),
  não só no trecho onde a mudança foi feita. Um efeito certo num pedaço e errado no resto é sinal de limite de área.
- Antes de explicar um defeito visual ("é reflexo", "é sombra"), confirmar a causa no código. Na dúvida, desligar o
  efeito suspeito e renderizar de novo.

## 10. Faces coplanares também no topo do muro

**O que aconteceu:**
- O miolo entre as ameias tinha o topo na mesma altura do topo das ameias. As duas faces disputavam o mesmo plano e
  piscavam no meio do muro.

**Regra:**
- Vale a regra 5 também para peças empilhadas lado a lado: se duas peças chegam à mesma altura, uma fica pelo menos
  2–4 cm abaixo. Conferir olhando de cima, ao longo do topo do muro.

## 11. Faixas e detalhes: peça única, colados na superfície, completos

**O que aconteceu (entrada do complexo):**
- A faixa vermelha e a de hieróglifos da torre paravam antes da quina, e a da face lateral começava depois: duas peças
  soltas em vez de uma faixa contornando o bloco.
- As listras coloridas da cornija eram caixas verticais em z fixo, enquanto a cornija é inclinada: flutuavam na frente
  dela e só existiam numa face.
- A trava de pedra e o nicho da face externa seguiam a inclinação da torre, mas no kit a trava pende no prumo e o fundo
  do nicho é reto (só a moldura segue a inclinação).

**Regra:**
- Faixas (pintadas, entalhadas, listradas) são **uma peça só**: contornam as quinas e encontram a faixa da face
  vizinha exatamente na aresta. A espessura delas tem que ser maior que a dos filetes que passam por cima, senão o
  filete as corta.
- Detalhes sobre uma superfície (listras, frisos, inscrições) são desenhados **sobre** ela: seguem a inclinação ou a
  curva dela (normal e pontos calculados na própria face) e ficam 2–3 cm à frente. Nunca caixas retas em frente a uma
  face inclinada.
- Um detalhe que existe numa face existe em **todas** as faces onde o kit o tem (cornija: as quatro).
- Antes de fazer algo seguir a inclinação de um bloco, conferir no kit se aquela peça segue a inclinação ou fica no
  prumo (travas, fundos de nicho, pilares costumam ficar no prumo).

## 12. Crítico no Kit Lab: no mínimo 2 rodadas

**O que aconteceu:**
- Modelos foram dados como prontos depois de uma conferência minha só. O usuário então achou defeitos que um
  segundo olhar teria pego: complexo espelhado, muro flutuando, muro atravessando a baía.

**Regra:**
- Antes de pedir aprovação, um **crítico** (subagente que não vê o código, só as imagens) revisa o modelo no Kit Lab
  em **pelo menos 2 rodadas**.
- **Material de cada rodada:**
  - capturas do Kit Lab, nosso modelo ao lado da foto do kit, nas vistas Frente, Trás, Esquerda, Direita, Topo e nas
    quatro de 3/4;
  - as mesmas vistas do **Complexo inteiro**;
  - a vista Topo com a foto sobreposta (opacidade ~50%);
  - a barra de medidas (nosso × kit 2,4×);
  - a contagem de magenta por vista.
- **O crítico responde:**
  - uma tabela de fidelidade por elemento (bate / em parte / falta / errado), com a mudança necessária;
  - os defeitos por severidade (Crítica / Maior / Moderada / Menor);
  - na última linha, `Maior severidade restante: <...>`.
- **Rodada 1:** revisão completa. Corrijo tudo o que for acima de Menor.
- **Rodada 2 em diante:** mesmo crítico, retomado com `SendMessage` para manter o contexto. Para cada defeito da
  rodada anterior ele diz corrigido / melhorou / igual, e aponta regressões.
- **Encerramento:** só depois de no mínimo 2 rodadas **e** com nada acima de Menor. Um defeito que resistir a 3
  tentativas reais vira limitação conhecida, registrada e mostrada ao usuário, como manda o `prompt.txt`.
- **Para o usuário:** o veredito da última rodada, a tabela de fidelidade e as limitações. Só então peço aprovação
  para aplicar em `src/`.

Capturas para o crítico, em `tools/kitlab/shots/` (precisam de `puppeteer-core` e do Chrome instalado; o servidor
do Kit Lab não precisa estar ligado). Eles abrem `tools/kitlab/kitlab.html` e usam `window.__kitlab.pick(id)`,
`setView(v)` e `look(olho, alvo)`:

```
node tools/kitlab/shots/kitlab_test.mjs  <pasta>                          # vistas fixas de alguns modelos
node tools/kitlab/shots/kitlab_backs.mjs <pasta>                          # magenta por modelo e vista (faces faltando)
node tools/kitlab/shots/kitlab_look.mjs  <pasta> complex "nome:ex,ey,ez,ax,ay,az"   # câmera livre
```

## Checklist antes de dizer "pronto"

- [ ] Medidas vindas do kit (`plan.json` e ortográficas), escala 2,4×, espelho em x aplicado.
- [ ] Kit Lab: peça isolada e complexo comparados em todas as vistas, incluindo Topo com sobreposição.
- [ ] Barra de medidas: diferença ≤ ~2 m por eixo, ou explicada.
- [ ] Magenta = 0 em toda peça isolada.
- [ ] Nada apoiado no chão sem base enterrada ≥ 2 m.
- [ ] Nenhuma face coplanar (afastamento ≥ 2 cm).
- [ ] Efeitos por altura (areia, poeira, umidade) presos ao chão do lugar, conferidos em vários pontos do complexo.
- [ ] Faixas contínuas nas quinas; detalhes colados na superfície que decoram, em todas as faces; prumo vs. inclinação conferido no kit.
- [ ] Nenhum trecho atravessando outro elemento.
- [ ] Página do Kit Lab e `dev.html` sem erros de sintaxe nem de WGSL.
- [ ] Crítico no Kit Lab: **≥ 2 rodadas**, a última sem nada acima de Menor (ou limitações registradas).
- [ ] Só então pedir aprovação; aplicar em `src/` só depois do "sim".

## Teste rápido de sintaxe do Kit Lab

```
cd source
npm run kitlab:build
node -e "const fs=require('fs');const h=fs.readFileSync('tools/kitlab/kitlab.html','utf8');fs.writeFileSync('kl_check.js',h.split('<script>')[1].split('</script>')[0])"
node --check kl_check.js && del kl_check.js
```

## 13. Compare in the kit's own camera

Every close photo session (`part_closeups.py`, `<Part>_closeups.json` in any `reference/kb3d/` folder) shows up in the
Kit Lab's photo list, grouped (orbit by height, eye level, each face near/far, elevations). Choosing one puts our model
in the very same camera when the model has `kitXform` (the kit's point at our origin, see the entrance's entry); `[` `]`
step through them. Overlay modes: Mistura (opacity), Diferença (what doesn't match lights up), Cortina (a wipe bar).
Before saying a part matches, check it in at least one close face photo and one eye-level photo, not only the elevations.
New sessions record each camera in the JSON; older ones are worked out from the shot names and the framed box.

## 14. No faces nobody sees

Faces that are never visible still cost memory and draw time. After a model's shape is settled, run
`node tools/kitlab/audit_hidden.mjs <model> [lod]` (with the Kit Lab server up): it renders every triangle by its
number from 600 directions (outside, round it at eye level and above, along the passage) and lists those never seen,
by place, material and normal. Typical waste, now avoided in the entrance: decorations glued to a wall keep their back
(use `fqd`, or a key without its back face); a wall behind a block that covers it; a bowl's bottom on its slab; the part
of a face under a collar. Remove at the source, then re-run the magenta check: a removed face can open a hole
(e.g. the cut's lid needs every solid's outline where the pyramid cuts it).

## 15. The kit's own mesh in the Kit Lab (local only)

`blender -b <kit.blend> --python tools/kitlab/kit_mesh.py -- D:/VSCode/atlantis/reference/kb3d/mesh <AssetId> [Part,...]`
exports the kit's parts (evaluated, triangulated, in the kit's world) to `reference/kb3d/mesh/` (git-ignored). The Kit
Lab reads them at run time ("Kit em 3D"): Fantasma (over ours), Arame, Raio-X (through), Só o kit; and a section plane
(Corte: height, depth or width) with "Só o perfil do corte": our cut line orange, the kit's cyan, worked out from the
triangles. Mapping: `kitXform` (c: the kit point at our origin, o: our offset), the pyramid's centre for the complex,
pyramid and wall, else the part's box centred on ours with its foot on the ground. NEVER copy this geometry into
`src/`, the build, the page or any committed file: it is licensed; we measure from it, we don't ship it.
Use the profile view instead of ad-hoc Blender slicing scripts: pick the axis, slide to the place, "Ver o corte".

## 16. Building a new model from the kit: the full workflow (learnt on Textile Artisan A)

The first critic rounds on Textile Artisan A approved things that did not match: the critic only had the kit's three
far renders and some section cuts, and for most angles the "kit" pane showed a photo from another angle. Never again:

1. **Close photos first.** The kit's `renders/` set is 3 far shots only. Before modelling, run the close session
   (textured, many angles and heights, cameras recorded):
   `blender -b <kit.blend> --python tools/kitlab/part_closeups.py -- D:/VSCode/atlantis/reference/kb3d/<name>_close <Asset> <MainPart> --with <all other parts>`
   (about 6 min). Give the model `kitXform` so the Kit Lab puts our model in each photo's camera.
2. **The kit's mesh** (`kit_mesh.py`, rule 15) for measuring: slice it (plan at several heights, elevation) and
   build from the numbers, not from the photos.
3. **Model in the Kit Lab** (workbench), magenta 0, hidden-face audit (rule 14).
4. **What the critic gets, every round:**
   - for 8 azimuths plus close-ups (foot, upper floor, back, top): four images from the SAME camera - ours, the
     kit 3D alone, Fantasma (kit over ours), Arame (kit's wires over ours) - tiled in one picture
     (`tools/kitlab/compare_quad.mjs`, built on `__kitlab.kit(mode)` + `__kitlab.look(eye, target)`);
   - the close photos matched to our camera (Kit Lab photo list, "Mesma câmera da foto");
   - the section check (`section_check.mjs`) report and its cut pictures.
   Tell the critic which props are left out on purpose, and that the kit 3D in the Lab is flat-coloured by material
   name (patterns and paint live in the kit's textures: see them in the close photos).
5. **Rounds until nothing above Minor**, then the user checks before anything goes to the game.
- (rule 4, closed faces) `extrude`/`extrudeX` close their ends with a fan from the FIRST point: a concave profile
  (an arch's curved underside) only closes right if that first point sees every edge. When the profile is reversed or
  mirrored, the first point changes and the cap goes wrong (holes, magenta). Build it once in a temporary MB in the
  orientation that works and `mb.add(...)` it turned, as the textile house's -x arch.
- (colour) Bare brick on the kit's plastered buildings is weathering: the white render stripped by the wind, mostly high
  up and on exposed faces. Draw it as white render with a ragged edge over brick (`worn` in the textile house), never as
  a neat painted band.
- (measuring) The kit's buildings are hollow shells: a horizontal cut shows TWO contours about 0.4 m apart, the outer
  face and the inside one. Fit the OUTER one (cast rays from the centre on horizontal sections and take the largest
  hit, not vertex bins of a vertical cut: big triangles give few points). The textile tower was first fitted to the
  inside face, then corrected by the critic (2026-11-27). Tell the critic too, or it compares with the wrong line.
- (closed faces) `mb.tube` caps only its LAST point: a free-standing pole needs two tubes from its middle, or a disc
  on its first ring (same frame as the tube: `x = vcross([0.13, 0.97, 0.2], t)`, `y = vcross(t, x)`). A flat decal
  standing off a curved wall shows its back at the outline: close its edges back to the wall.
- (windows and doors) Measure each opening in its OWN plane: fit the plane by PCA of its leaf material (centre and
  normal), then draw an elevation and sections in that frame (u along, y, q out). Kit windows that look alike are
  often one model placed twice, rotated or shifted in y: measure one, reuse it with the offset. Before modelling a
  window, check the kit has it at all (the textile tower's back window was invented). A part that leaned on a wall
  (a corbel) needs its back face closed when the wall behind it moves.
- (openings) To open a window into a room: cut the hole in the outer skin AND in an inner lining (the kit's wall
  thickness), close the reveals or cut the hole a little wider than the frame so its edges hide inside the jambs, sill
  and head. On a curved wall, measure the hole along the window's own axis, not along each wall segment, or segments
  near its ends stay uncut (their back faces show through the leaf's holes).
- (plan changes) When a ring's shape changes (new corners, new point count meaning), check every loft that pairs it
  point by point with another ring: paired corners that no longer match twist the loft and show its back. A nearly
  flat loft between two rings is better made as one flat face. The 13 standard magenta views missed this (it shows
  from low behind, camera -10.5, 8, 35.9 -> 0, 15.8, 0): after a plan change also look from below at the overhangs.
- (cloth) A double-sided sheet is one surface drawn twice, once wound each way, not two layers a few cm apart (from
  some angles the far layer pokes through and shows magenta). Its quads are not flat: the reversed copy must be split
  on the SAME diagonal as the front one (quad(a, d, c, b), not quad(d, c, b, a)), or the two copies differ and one
  pokes through the other. The sails are measured from the kit: corners from the boundary's sharpest turns, edges
  resampled between them, a Coons patch over them, then each grid point moved along its normal onto the kit's surface.
- (cloth) A tent over a pole frame: its top as heights over the plan (the kit's cloth top), in panels whose edges
  follow the cloth's outline (a square grid over the plan leaves stepped edges), then flaps hanging from the outer edges
  to the kit's hem. Lift the cloth over every pole beneath it (and a soft dome over a post's head, not a peak).
  A cloth hung over a rope: per column its top at the rope and its hem, each column at one depth (vertical pleats);
  take the hem from points over the kit's triangles, not their corners (a hem's triangles are long).
- (cloth) A cloth folded over a rung has TWO layers (front and back of the rung, often of different widths and
  lengths): one grid with a median depth per column collapses them into one. Split the kit's points by side of the
  rung (the crest, near the rung's plane, in both), one grid per layer, each with its own top, hem and width; pack the
  rows near the crest (the cloth wraps the rung within a few cm) and take the layer's outer face there, not the median.
  Take a column's top from a narrow window, or a rounded end comes out pointed.
- (check the carrier first) When a measured cloth is pierced by the pole or rung it hangs on, cut both (ours and the
  kit's) at the same place before moving the cloth: the cloth was measured on the kit's carrier, so if ours is thicker
  (the rack poles were r 0.14 vs the kit's 0.09) it is the carrier that is wrong. Without the server, a Python ray
  cast of the kit's meshes from the same camera stands in for the kit 3D view.
- (hidden faces) To find faces that are never seen: an ID render (one colour per triangle, back faces culled as in the
  game) from cameras all round the outside (per height band, the outside found by flood-filling a plan grid of the
  geometry), then each triangle never drawn is a candidate. Remove only by rules in the generator, then check that
  every triangle seen before still exists: a never-seen triangle hides nothing, so removing it changes no pixel.
  Expect seams: a face "behind" a 1 cm slit or a corner seam is seen through it at a slant; close the slit (a body
  under a roof up to the roof itself) or keep a margin at the corners, near openings and where pieces cut each other.
- (flicker) Faces in one plane facing the same way flicker. Look for them by pairs: same facing (from the vertex
  normals, not the winding: before build() half the triangles are wound the wrong way), ALL corners of each within
  1.5 mm of the other's plane, and an overlap of area (clip one by the other's edges, the inside taken from the
  clipping triangle's own turn). unflicker(mb) sets the smaller flat face back 2 mm into its solid at the end of the
  build. The game's depth (depth32float, reversed) resolves far under 1 mm; the Kit Lab's (24 bits, near plane 0.05)
  about 0.5 mm at 20 m: so 2-3 mm apart don't flicker.
- (data) The kit's measured props held exact duplicates (one turned pot three times over, two planks twice): duplicates
  in a data list are drawn twice in one place and flicker. Take them out of the data.
- (memory) A grid sheet (drape, sheet): one vertex a grid point a face, shared by its quads, not four new ones a quad.
- (a building's items) Each smaller item is its own entry folded under the house (parent), as the complex's parts:
  our triangles wholly inside the kit part's box (8 cm round), in place, compared in the house's frame (kitXform), with
  its own renders: `blender -b <kit.blend> --python tools/kitlab/asset_detail.py -- <out> <Asset> --only P1,P2,...`
  (4 azimuths at 22 deg and the 5 elevations each, about 2 min for 20). An item not modelled yet: build null and a
  kitInfo, the kit alone.
- (reusing an item) The kit's buildings carry their own COPIES of shared props (no shared mesh data): find the same
  item by its shape (vertex count, sorted dimensions, sorted distances to its centroid; a Blender script, read-only).
  Then: (1) the placement is not just the two world matrices: a copy's mesh may be stored turned inside its data (the
  Musician's door, a quarter): fit the two kit meshes (try the yaws, keep the nearest); (2) take the item from the
  source built WHOLE, without the faces culled as hidden by its old neighbours (meshKitTextile(lod, true)); (3) check
  the source is right before copying it (the textile "drum" is still a crate there: not taken); (4) an item that sat in
  a frame there needs that frame here (the door's jambs), or its open edges show.
- (props from the kit) `tools/kitlab/kit_pieces.py` turns a kit item into measured pieces for `obbItem`: per connected
  piece and material, a box; a flat piece by its outline (a convex hull simplified one point at a time: dropping all
  "near-collinear" points at once deletes the corners too); a disc or ring only when its outline is round (a square
  door leaf passed the size test); a turned piece only when its section is round (square legs are not); a curved long
  piece (a harp's bow, a lion-foot leg) swept along its centre line; a hollow flat piece split until each part fills
  its outline (a frame round a hole keeps its outline). Items in groups are one merged mesh in the kit: separate them by
  connected pieces. The same item turns up in many groups at other scales (the drums: one mesh, small and large).
- (items' entries) Draw each item by itself for its entry (muItem), not a crop of the house: a crop with room to spare
  takes in bits of the walls next to it.
- (cloth props) kit_pieces.py also gives: C a cushion (a box blown round), U a squat turned piece (a pouf; its radius
  the median of its sides' reach, so a cushion leaning on it doesn't swell it), G a lying cloth (heights over its plane,
  sampled over its triangles, not only their corners), M a hung sail (its four corners: the two farthest apart, then
  the farthest from their line each side; a grid between them laid on the kit's cloth). A cloth that leaves more than
  a fifth of its height grid empty is a sail, not a lying rug.
- (building parts) The wooden annexes go through kit_pieces.py with --boards: a building's warped planks are boards, not
  swept pieces (swept, a plank twists and shows gaps); a big hollow piece (walls round a room) is cut plane by plane into
  plates of rectangles, so its door and window stay open; a flat piece round a hole becomes rectangles. Reuse what is
  already modelled instead of measuring it again (the oil lamp on the shed: the textile house's lamp, moved).
- (building detail from the kit) Bare brick on a plastered wall is the kit's MudPlasterBrickB, recessed 4 cm behind the
  plaster face: take its patches as plates (kit_pieces shell) and bring them 5 mm proud of OUR wall, or they hide in it.
  A window set into a solid block needs its opening cut (a niche, dark behind) before its measured pieces go in.
  `kit_pieces.py --box x0,y0,z0,x1,y1,z1` measures only a region of a big part (a window, a frieze). Plates by plane
  do NOT work for crenellated parapets (the merlons and the wall below share a plane and fill in): keep boxes there.
  Cloth colour by the kit material: TentPatternA madder, B turquoise, C / FabricTentC teal, FabricTentA white,
  FabricTentB red, FabricTentBlueA blue.
- (user, 2026-11-29: "não está seguindo o limite e medição") NEVER let an extractor approximate a shape it can't
  do: no stacked boxes for a moulding, no 6 cm rectangle grids for a lattice, no solid block for a cloth. Each part is
  measured and built in its own way, as on the textile house: a moulding is a LOFT of its profile cut every 2 cm (each
  side measured: the Musician's cornice has one profile, each side shifted by its own offset); a flat piece with holes
  is its measured OUTLINE (kit_pieces 'L': the boundary loops of its face, simplified to 8 mm, triangulated by us,
  holes kept; loops that cross are separate boards, only a loop wholly inside another is a hole; walk the boundary
  edges turning always the same way, or a loop crosses itself; check the triangles' area against the outline's); a
  folded cloth is a height grid per facing. Then compare at the kit's own limits (corners, ends) in compare_quad.
- (opening a part) Opening something (a loggia, a doorway) exposes the inside of what was built round it: close it
  as the kit does (the loggia's ceiling and joists) before checking.
- (wood check, both ways) Before calling a building's timber done, measure coverage, not pictures:
  `tools/kitlab/wood_check.py <our mesh dump>` samples the kit's wood every 4 cm and ours every 4 cm; kit wood with
  nothing of ours within 5 cm is MISSING, our wood with no kit surface within 5 cm is EXTRA (stacked boards, boxes over
  openings). Group the misses by kit part and material to see which piece. Musician, 2026-11-29: 21% missing / 11%
  extra (hand-made boxes for bands, decks, stairs, frames; extractor boxes round hollow assemblies; rounded sweeps of
  flat warped boards) -> 0.9% / 1.0% after: every timber of the block from the kit (kit_pieces --mats Wood), a box or a
  prism only when the kit's triangles really fill it (area check), else plane by plane; boards never swept unless round.
  Painted wood (WoodPRed) counts as wood with our red paint, not as wrong.
- (colours) The Kit Lab's "kit 3D" pane is flat-coloured by material name, NOT by texture: judge colours on the
  textured photos only (Musician: the lean-to cloth FabricTentBlueA is blue; TerracottaTile is red-brown terracotta).
  A check by material must also cover non-wood: the Musician's stair is Mud, so a wood-only check let it vanish.
- (domes with openings) A dome is a SHELL (outer profile with its skirt, inner profile, the oculus' rim) cut on a fine
  grid where the openings are (5 cm rows, 1 deg); the outer face loses only quads wholly inside an opening, the inner
  any it touches, and the reveal runs exactly from the inner face to the outer at each height (not past them, or its
  back shows), with a thin frame on the inner face round each opening.
- (user, 2026-12-02: "parece que não é maciço", "faces que não existem no kit", the woodpile, crates B) Timber as
  plates by plane ("shell": each plane of the kit's faces a 2 cm plate) is NOT solid: the plates float apart at the
  corners, merge planes of different depths into one (a stepped rail) and their outlines span a lattice's openings.
  Long wood is SOLID MEMBERS now (`kit_pieces.py --solid`, kind 'X'): cut the piece across its length every 1.5-8 cm,
  chain each cut's segments end to end (1 mm) into groups, each group one board's section (its hull, measured),
  follow each group from cut to cut (the overlapping, most alike one; a merge or split starts a new member), loft the
  member through its sections (kept only where its shape changes, 4 mm), its ends on the kit's own corners (a
  slanted cut kept) and closed. One mesh holding a bundle (the woodpile's crossing boards, a crate's brace on its
  planks): what the members leave is taken again along its own length. Open cuts (a board lying on another, the face
  between left out by the kit) close by their hull; thin open cuts are a board's relief on a panel; a short thin open
  scrap is dropped; a section that slides out past the piece is dropped; a panel with slots is also tried cut the
  other way. Round pieces (poles, discs, hoops) stay turned. Musician: wood 0.5% missing / 0.8% extra; magenta 0.
- (cornice tops) A profile that turns back over a deck (the Musician's cornice top) has steps that are TOPS though
  traced outward: show them from above too, or a magenta line runs round the roof.
- (small items, 2026-12-02) Nails count: a metal piece 1.5 cm across is kept (crates, doors, the bench's top).
  A board's section may be CONCAVE (the groove between the bench's two top boards): when a closed cut's own outline
  leaves its hull by 3 mm or more, the member is lofted through that outline (same point count along it), its ends
  triangulated by us. A frame cut one way leaves its stiles: every piece is also tried cut the other way, and what is
  left is taken again (open cuts allowed); a member dropped (slid out, scrap) must NOT count its faces as taken.
- (pots) A turned pot is a measured SHELL: rays from its axis every 5 deg and 2.5 cm against the kit's mesh give the
  outer and inner wall, the floor and the mouth; where no ray hits, it is broken (ClayPotA is a broken jug: its hole
  left open, the break's edges between the walls). Check what an item really is before reusing one: the Musician's
  ClayPotB/D are the painted jug (one kit pot), not the textile's pot. Paint bands from the textured photo by height.
- (reuse) "Use the one already made": find it by fitting the kit meshes (ICP on the wood, 0.6 mm): ClayPotsB's crate
  is CratesA's first crate turned 90 deg; copy our pieces with that move.
- (panels in relief, 2026-12-02: the chairs' backs) A thin broad panel with a frame proud and a panel sunk on both
  sides is built by LAYERS: its faces facing each side grouped by depth (2 mm), each depth's own outline (holes kept)
  built from the panel's middle out to that depth. Slicing it into members left gaps and doubled pieces. When the
  hole-bridging triangulation fails, cut the region into strips between its corners' heights (even-odd) and check the
  area against the kit's faces, not against the loops' (their nesting can be wrong).
- (concave members) A member lofted through its concave outline must keep its whole length: the stations where the
  outline isn't found take the nearest good one's (the bench's top had lost a metre).
- (doors, 2026-12-04) A door leaf's planks are cut by the kit (slanted tops of an arched leaf, ragged ends): slicing
  across the length makes them square. Built by their face outline (layers; `kit_pieces --planks`) they keep the cut.
  Only where the planks are flat: warped planks in relief (the back double door D/E) open gaps that way; keep slices.
- (doors) A "reused" item may not be the same: the Musician's DoorA is a ragged plank door, the textile's is not. Look
  at the kit 3D before reusing.
- (doorways) Check what is BEHIND a door: the kit's doorways go through the wall (0.89 / 1.47 m), the room dark
  beyond; on a solid block the leaves' gaps show the wall's paint and the door reads as a grille. The wall's outer
  slab holed with the measured outline, a dark plate at the reveal's end. The arched trim round a doorway may live in
  the building's part (BuildingC MetalTrimA), not the door's: search every part near an item for what frames it.
- (trims along a path) An arch trim: the kit's own cuts at stations along its path (horizontal up the jambs, radial
  round the arch), each resampled by rays from its centre, lofted; jambs and arch as separate members so each end's
  cap faces along its own member.
- (look) A member the same colour and facing as what it lies on (the D/E braces) is nearly invisible at a distance
  in our flat shading while the kit shows it; check close before thinking it missing.

- (roof hips, Musician A annex roof) A board's narrowing end is not a "fused" board. In a bundle (one mesh, many boards)
  a cut under 70% of the median section was taken as fused into a neighbour and the whole section carried on; at a
  board mitred at a hip that carried the full board to its end, through the next one. Now carried only between good
  cuts; past the last whole cut a cut closed all round stays as measured (an open one, the end under the next board,
  is still carried).
- (ends) A member's end corners go on only to kit points its own faces reach from its section through faces that share
  corners (`reach` in kit_pieces.py), not to a neighbour's point that merely lines up.
- (scraps) An 'X' member 80% or more inside a bigger one is a scrap of the cut, its faces inside the other's (they
  flicker): left out (`buried`); a small sliver (diagonal < 0.7 m, under 15% of the other's volume) at 40%.
- (measure first) Horizontal and vertical cuts, ours vs the kit, each piece numbered, showed where the surplus was;
  a ray through the image pixel names the piece there. A box-limited check makes the kit "miss" where a big kit
  triangle (the roof's hidden base) has its centre in the box and runs out of it: not ours missing.

- **Openings through a solid block (2026-12-05, Musician A frieze slits).** Measure the hole by cutting the kit's wall at
  several depths: the slits are three layers (outer 0.19 m at full width, a narrower middle lip, the inner part full width
  again). Rebuild only that patch of wall as slabs with the holes, one slab per paint band, and carve the solid box around
  the patch. When carving, check which side the wall's inner face is on: a test written for one side (`xi > x0`) put a
  solid block back into the +x opening. Wall rings marked `'open'` in workbench `obbItem` are runs that are not closed
  (reveal faces cut at the band edges).

- **Fills behind a moulded profile (2026-12-05, Musician A roof).** A box filling the inside of a cornice must stay inside the
  profile's innermost point at every height it spans. The loggia ceiling (to 28.95) and the top fill reached the wall line,
  but the cove there is 0.27 m inside the wall, so both came out through the curve as a "block". Cut the box at the height
  where the profile crosses the wall line and inset it above that. Check with `section_plot.mjs` across the edge, not by eye.
  The kit's roof top is a flat band at 29.2 out to a rim 0.23 wide (29.2..29.406) round the plank deck. Measure it on all
  four sides: the x sides sit 3 cm further in than the front and back.

- **An arched opening through a lathed shell (2026-12-05, Musician A dome).** Skipping whole cells that touch the opening
  leaves stairs. Cut each touched cell exactly instead: in (arc length, height) coordinates, take the cell minus the hole,
  as the parts outside each hole edge in turn, then map back with angle = s / r. That subtraction only works if the hole
  is **convex**. The kit's inner arch had 3 mm dents near its crown, and the cut left a sliver of wall inside the opening;
  lift dent points onto the hull. Measure the kit's opening from its reveal faces (normal across the radius), outer and
  inner apart: this arch is stilted, wider outside, with a sill sloping inward. End the reveal exactly on both faces.
  Standing proud of a face, its back shows from the side as a magenta line. Short of a face, a hairline gap shows.
  Find a stray magenta pixel by raycasting it against `__kitlab.build(id)` (vb stride 5 floats, ib).

- **Fallen plaster is a recess, not a decal (2026-12-05, Musician A walls).** In the kit, MudPlasterBrickB lies 3-4 cm behind the
  plaster face and the plaster's own edge forms the step. Brick plates laid on the face, with outlines rasterised to a 6 cm
  grid, read as stairs stuck on top. Do it from the kit's own triangles instead:
  1. Take every patch triangle with an axis normal and assign it to the plane of ours in front of it that covers it most.
  2. Replace each of our faces it crosses by that face minus the patch triangles (convex clipping, no grid).
  3. Add the brick floor at the kit's depth, and edge walls along the patches' outer outline. A patch edge is outer when no
     other patch triangle lies just beyond it.
  4. In workbench, drop the original faces by their rounded vertex keys after the walls are built (`muPatches`).
  The data depends on our faces: if the walls change, re-dump them and rerun bricks.py.

- **Convex kit parts are planes, not slices (2026-12-05, Musician A metal brackets).** Check a kit part's connected
  component: if every vertex lies behind every face plane, it is a convex solid. Describe it by its measured face planes
  and rebuild it as their intersection (`convexSolid`). Slicing such a part into a loft gives wobbly edges and extra faces.
  The brackets (plates, struts, beam plates, nail heads: 56 parts) went from 33-408-point lofts to 6-14 planes each.

- **Non-convex kit parts as flat faces (2026-12-05, Musician A wood, BuildingB W/J).** For a part that is not
  convex (a curved lattice frame, notched planks), group its triangles into flat faces: same plane, joined by edges.
  Keep each face's measured outline, holes included, and triangulate it ourselves with ear clipping and bridged holes
  (obbItem kind 'F'). The result has the kit's own facets and no ring-slice faces. Check that the total area matches
  the kit's.
  - 384 parts were done this way.
  - The kit parts we had left out stay out.
  - Our pieces that no kit part covers stay in (the 4 boards of the top ring).
  - BuildingA got the same treatment (wood W and plaster Q, 255 parts). It used brep2.py, which takes the asset and
    the classes as arguments. Cloth (Fr) stays a cloth grid.
  - The same was done for RoofStructureA (W, V, G, R, Q), RoofStructureB (W, G, R) and WoodC (kit BuildingC's wood,
    class W): 612 parts. Run `brep2.py <mu> out asset classes [key] [material]`.
    - The build went from about 8 MB to 15.6 MB, because the outlines now carry every vertex of the kit's facets.
    - Before any of this goes into the game, consider merging collinear outline points or quantizing to mm.
    - In the magenta audit, a camera inside a solid (for example 14,10,-2 is inside the main block) shows whole-screen
      magenta. That is not an error.
- **A kit part can mix materials (2026-12-05).** The red gallery's corner boxes (kit BuildingB) are one connected part
  made of WoodB and MudPlasterBright. Classing a part by its first triangle (Q) left it out, so the corners came out
  open. Class every triangle by its own material and group faces by class too (comps `tcls`/`classes`).
  - For lists cut out of a bigger item (WoodC from BuildingC), take only the parts whose materials are all in the list.
    Otherwise the main block's mixed parts get drawn twice.
  - Do not re-wind the kit's triangles by volume: open shells get turned inside out (magenta). Keep the kit's own winding.
- **Recesses by whole polygons (2026-12-05).** Cutting each of our faces by each kit triangle in turn left slivers
  (3,939 triangles). bricks2.py instead works with shapely (installed locally, tools only):
  - Per wall plane, take the union of the patches clipped to our faces. Subtract it from the faces it touches, grouped
    by their colour, and triangulate each result once with ear clipping and holes.
  - The recess floor is the patch union, triangulated the same way.
  - Edge walls go only where our wall continues beyond them. Nothing goes on the wall's own edge (corners, openings).
  - At a corner recessed on both sides, each floor stops at the other side's depth, so no fins cross.
  - This gives 1,549 triangles.
- **Fallen plaster has depth, not a floor plane (2026-12-05, user correction).** The kit's MudPlasterBrickB inside a
  patch lies at many depths and in many directions (here 0 to 13 cm). The plaster's edge faces round it are the kit's
  own, not quads we add. Using only the axis-facing brick triangles on one median-depth plane dropped about 5.5 m² of
  faces, and the user read that as missing faces.
  - bricks3.py takes, per wall:
    - every brick triangle facing out within 20 cm behind the face;
    - the Mud* plaster triangles behind the face within 3 cm of them.
  - It moves those onto our walls along each wall's axis. Corners take both shifts, which are only 1.5-4 mm.
  - Each kit face is kept as its outline, triangulated by us.
  - Our wall is cut by their projection, with the kit's sub-mm seams closed by a mitre buffer (a round buffer adds arcs).
  - Quads close only the edges where no kit face stands (at our own jambs and ledges): in brick colour on the wall's own
    edge, in the wall's colour inside.
  - Ear clipping with bridged holes can cover the hole: a whole patch on the -x wall vanished under one wall triangle.
    Triangulate polygons with holes by `shapely.constrained_delaunay_triangles` and check the area.
  - The kit's plaster edges are MudPlasterBright. Colour them our plain plaster (the commonest wall colour), not the
    wall's paint band.
  - Do not add closing quads on the wall's own edges (corners, ledges): they stood as extra faces.
  - Cutting a strip at corners recessed on both sides opened see-through gaps elsewhere. Not kept.
  - The -x/front low corner: the kit cuts both walls back to an inner corner line. Done as a notch on each wall,
    traced from the kit's three corner points moved onto our walls, not by a general rule. The general corner-strip
    rule opened gaps elsewhere.
  - A see-through line inside a patch can be our own inner face behind the wall (z 15.73, the front band's back) running
    out to the -x wall. Cut it where the -x recess crosses it.
  - Turning a whole class into B-rep parts (WoodC, RoofStructureA) brings in kit pieces our older procedural geometry
    already stood for: the cornice's wooden band and top ring (WoodC part 60), the floor slab under the tiles
    (RoofStructureA, a copy of the old 'Q' plate). Coplanar copies flicker. After each such pass, run the
    coplanar-overlap check (faces at the same plane within 4 mm, overlapping, facing the camera). Keep the kit's piece
    with its own material, and remove our copy or move it 1-2 cm inside.
    Measure the plane distance per vertex: comparing the planes' n·p values matched faces 6 cm apart on tilted boards.
  - The drum (meshKitDrum): its wicker lay 2-6 mm over the hide along the same profile, and the two flickered. The hide
    under the wicker now sits 1-2 cm in. Only the hide above and below the wicker shows, and that part is unchanged.
  - WoodC part 60 is the kit's whole cornice, 27.3..29.41: torus, band, cavetto, slab, cove, lip, the ring round the deck,
    and the plate under it. It is a closed wooden shell. Our plaster profile (PF/RS) copied it all round and was removed.
    The back row of dentils is WoodC part 71, so ours is only on the other three sides.
    The frieze's ochre box now runs between its red bands, not under them. Its ends stop 1 cm into the slit walls' ends.
  - The kit's dentils are four parts of the material Mud, the cornice's own, one per side (BuildingC parts 87..90,
    26.94..27.38, 13 cm deep, teeth included). The B-rep pass took only the back one (WoodC 71), the only one an old
    item of ours stood near. The other three stayed as our boxes on a plaster wall, a mix of wood and plaster at the
    corner. All four are now the kit's parts (scratchpad mu/dentils.py: flat faces, shapely constrained Delaunay).
    Our dentil boxes and the 0.11 band at 27.18..27.3 are gone.
  - comps() classes the material 'Mud' as W, while K.cls('Mud') gives Q. Check the class a part is given before
    trusting a "wood" list.
  - Cutting out a code block can drop the closing brace of the enclosing block. Run `node --check workbench.js` after
    such edits: the build alone does not catch it.

### Musician A — aberturas magenta nas quinas e juntas (2026-12-05)
- O magenta que sobrou depois dos recessos não era fresta: era a face de trás das nossas próprias peças vista pelo oco do recesso. Há três casos:
  1. A face interna de uma junta entre caixas (topo, fundo ou ponta de laje) que o oco atravessa. Corte essa face onde o oco passa, até a profundidade do recesso ali. Registre o plano dela em `MU_BRICK.planes`, senão o `muPatches` não a remove.
  2. A quina onde o oco de uma parede chega ao plano da outra. Ali a outra parede também abre, na profundidade que o oco tem na própria linha da quina. É o entalhe do kit, que volta pelos dois lados.
  3. A borda de um recesso. Ela fecha quando o nosso sólido continua além dela. Fica aberta quando a parede vizinha também está cortada ali (use a área já com o entalhe da quina, `HX`), senão sobra um quadrado solto.
- Para diagnosticar, dispare o raio listando todos os acertos (`rayall.mjs`), não só o primeiro. Uma face BACK a 1–3 cm de uma face da frente indica uma junta interna à mostra.
- Na quina −x/frente, o tijolo do entalhe do kit corta a quina na diagonal, até 36 cm de profundidade. O limite de 20 cm por parede descartava esses tijolos, e o corte ficava aberto sem fundo. Esses tijolos passaram a ser aceitos só nessa quina. Uma regra geral para todas as quinas alargou o corte da parede z=10,02 e abriu a quina +x.
- O tijolo dos recessos é o material TRIM do jogo, claro e rosa-acinzentado. No painel do kit, o MudPlasterBrickB deste prédio sai marrom, mais escuro que o reboco. Não dá para trocar sem mexer no shader do jogo ou usar um pigmento já existente.
- Na mesma quina, a parede da frente era cortada por uma caixa reta com a profundidade do oco. No kit, o reboco da frente segue o contorno recortado dos tijolos, e a caixa deixava um vão entre o corte e os tijolos, por onde se via o interior. Agora a frente é cortada pela projeção dos próprios tijolos da quina (que a parede −x emite). Nessa área a frente não ganha piso de fresta: os tijolos já estão lá. Sem isso, o piso aparecia de costas pelo entalhe da −x.
- No entalhe de quina em caixa, tire da caixa a área onde o kit ainda tem reboco na face daquela parede. Na quina +x / z 10,02, o kit corta só a parede z; o reboco da +x continua inteiro no alto, e a caixa abria um furo para dentro.
- Faixas pintadas que terminam 1 cm antes da faixa vizinha (para evitar faces coplanares) deixam uma linha de parede nua. Feche o centímetro com uma tira só na face (caixa de espessura `o`) e não estenda a caixa inteira, porque a tampa dela coincidiria com a ponta da parede.
- `cropMesh` de um item emprestado de outro prédio leva junto o que estiver na caixa. A lâmpada da casa têxtil trazia um remendo branco da parede de lá (x −8,44): use dois recortes (o item até antes da parede, e o suporte separado).
- As lajes das seteiras (`MU_BLD.Slits`) não têm face de cima. A faixa vermelha sai 1 cm além do ocre que fica em cima dela, então esse topo ficava aberto e mostrava o verso das tampas. Fechei com uma face horizontal só nesse centímetro, nos três trechos de cada lado.
- Capitéis das colunas do terraço:
  - As pétalas medidas do kit (`WoodC` 214–217) ficavam enterradas, porque o sino seguia o raio máximo, já com as pétalas.
  - Agora o sino segue o menor raio de cada altura (o fundo entre as pétalas), medido com raios disparados do eixo no TrimColumsE.
  - Não monte o sino pelo raio máximo do relevo: ele coincide com as peças das pétalas e as faces brigam.
  - O kit tem o mesmo capitel nas três colunas (diferença de até 5 mm, mesma orientação). Por isso as pétalas da primeira coluna foram copiadas para as outras duas pelo espaçamento.
- Capitel do kit (BuildingC, TrimColumsE e Mud), medido peça por peça:
  - Copo liso (Mud), de 9,552 até 11,93, com borda r 1,958 em 11,794 e disco no topo. Não há ábaco quadrado.
  - Pétalas: 8 baixas (até 10,78), 4 médias a 45° (até 11,46) e 4 grandes (`WoodC`).
  - 5 anéis no fuste: 4 retos chanfrados (8,31 / 8,59 / 8,86 / 9,14, cada um com uns 12 cm de altura e r 0,94) e 1 arredondado (9,41–9,55).
  - `MU_CAP` guarda o raio externo das pétalas (sem as grandes) numa grade de 1,875° × 2,5 cm. Onde não há pétala fica o raio do copo. A borda de cada pétala foi medida por bisseção em cada linha, e as linhas são costuradas em zíper por ângulo.
  - As pétalas agora são uma malha nossa em (θ, y, r). A borda de cada pétala foi achada por bisseção nas linhas e nas colunas, e cada ponto de borda virou um par afastado 6 mm (um lado na pétala, outro no copo). As amostras da grade a menos de 1,2 cm da borda saem, e tudo é triangulado por Delaunay. Com pares quase colados (0,3 mm), o Delaunay cruzava a borda e serrilhava. Ficam 17,9 mil vértices e 35 mil triângulos, 424 KB em base64 (Uint16).
  - O par fica na normal da borda, e não no eixo da grade. A tangente sai por PCA dos pontos de borda vizinhos num raio de 4,5 cm. Na ponta das pétalas médias o arco é quase horizontal, e o par no eixo θ mal cruzava a borda, o que serrilhava. "Bordas" achadas onde só há rampa (o copo sobe 17 mm a cada linha de 25 mm) eram falsas e saem: o raio precisa saltar 3 mm em 2 mm. O resultado tem 6 mil vértices e 139 KB (scratchpad mu/capmesh2.py).
  - Dobra na ponta do arco: a borda tem um chanfro de ~1 cm. Em corte oblíquo, o raio sobe 2 mm a cada 2 mm, e o teste de "rampa" descartava esse trecho. O salto passou a ser medido como altura acima do copo (a rampa do próprio copo some) numa janela de ±5 mm. A normal da borda vem do kit (12 direções, fica a que mais separa pétala de copo), ou da linha dos pontos de borda vizinhos quando ela é reta. Os pares ficam a 9 mm, fora do chanfro. Pontos de borda extras são bissectados entre vizinhos (~1,2 cm), e a grade sai a menos de 2,4 cm da própria borda, para não deixar um ponto da grade em cima dela (espícula). Testado e pior: densificar a 6 mm (pares se cruzam, dentes) e variar a distância do par por ponto (facetas alternadas). Resultado: 9,3 mil vértices, 218 KB.
  - Facetas no chanfro: tinham duas causas. (1) "Bordas" falsas na superfície da própria pétala, que perto da ponta sobe 5 mm por cm. O teste de borda agora exige 9 mm por cm. (2) Normais planas. As pétalas agora têm normais suaves entre faces a menos de 34° uma da outra, e a quina do chanfro continua viva. A normal de cada ponto de borda é a sondada (24 direções), alinhada à linha dos vizinhos quando reta e suavizada com os vizinhos num raio de 2 cm. Resultado: 8 mil vértices, 186 KB.
  - Sino de vento da varanda (2026-12-11): faltavam o cordão, o nó e a armação de metal; só havia tubos e disco (WoodC 301–313). No kit ele é o mesmo sino do alpendre +x (RoofStructureA 160–183) em escala 1,5× (os tubos batem com 2 mm), então a armação (160) e os cordões (173–182) são copiados dali em tempo de execução, escalados em torno do disco. Antes de medir de novo uma peça repetida, comparar com a cópia que já está completa. Cuidado: o grupo `MU_BLD.Bamboo` (os dois sinos) está depois de um `//` na linha do WoodC e nunca é construído; não ligar sem tirar os tubos duplicados. E nos itens `V` o campo do centro nem sempre é vetor: `c.map` derrubou a construção inteira e o visualizador mostrou outro modelo (limites de ±200 m, tudo magenta).
  - Corda caída do sino da varanda (2026-12-11): no kit, o nó do sino segura uma corda que cai até y 11,44 e sobe até um segundo gancho 2,4 m adiante na viga, com nó e ponta solta até 11,17. O gancho e o nó são cópias deslocadas dos do sino (dz 2,408 e 2,399, medidos). As duas cordas são varreduras `S` medidas no kit (`MU_ROPE2`, scratchpad mu/rope2.py): corte a cada 2 cm por planos fixos (z na corda caída, y na ponta solta), centro e meias-larguras do corte. Cortando por um plano fixo, a elipse medida já inclui a inclinação da corda, então eixos fixos dão a seção exata. Os cortes finos das pontas (meia-largura < 1 cm) são a tampa da corda dentro do nó: ficam de fora.
  - Potes de barro C e E (2026-12-12): são a mesma malha do kit (8188 triângulos, perfil idêntico; o E está afundado 7,9 cm). O perfil antigo tinha 11 pontos a cada ~12 cm, pé 0,34 (o kit: 0,236), sem lábio, sem frisos (só pintura) e maciço. Agora o `POT.C` é o perfil inteiro medido (scratchpad mu/potprof2.py): corte a cada 1 mm, raio máximo por fora e mínimo por dentro, simplificado (Douglas-Peucker 0,5 mm), mais o fundo em prato tirado das faces voltadas para cima. `meshKitPot(prof, base, 'full', bands)` gira esse perfil fechado e pinta por altura, cada trecho da mesma cor no seu próprio lathe: assim os frisos em relevo continuam visíveis (uma casca de pintura 6 mm por fora os cobriria). Quantos lados: contar os ângulos distintos de um anel do kit (aqui 64, 5,625°).
  - Potes de barro B e D (2026-12-12): a mesma malha do kit (3504 triângulos), um torneado de 24 lados com anéis explícitos. Estavam como casca (`MU_SHELL`, cortes de 2,5 cm, 72 ângulos) e o kit atravessava a casca em manchas. Num pote torneado do kit com anéis, o perfil exato é a sequência de vértices de um meridiano, seguida pelas arestas da malha (scratchpad mu/potmerid.py): começa na borda do fundo e termina na borda do fundo interno, porque as tampas planas são trianguladas por dentro, sem leque do centro. Girado com o mesmo número de lados e na mesma fase (`meshKitPot(..., 'full', bands, 24, a0)`), reproduz o kit sem aproximação. Fase: o `lathe` põe x = r·cos a, z = r·sin a, e o `addAlong` com eixo y gira +90°, então a0 = ângulo do kit − 90°.
  - Pote F e grupo A (2026-12-12): ambos torneados de 32 lados no kit. Perfis exatos pelo meridiano (scratchpad mu/potmerid2.py, que acha sozinho o número de lados e a fase). Se o fundo interno for uma tampa sem vértice no meridiano, o caminho para na parede: completar com a borda da tampa, achada pelas faces planas voltadas para cima (no F, 0,407 a 1,43 cm). Os panos sobre os potes do grupo A são medidos por raios a partir de um ponto no eixo (mu/cloth_lid.py: 2° de elevação × 3° em volta, a face mais distante, null abaixo da bainha), guardando só a distância por raio (`MU_LID`, 30 KB para os dois panos, que são iguais com diferença de 0,2 mm). As duas faces levam normais suaves. Voltas de corda que se sobrepõem em altura: separar por conectividade da malha, não por faixas de y. Mancha escura no Fantasma não prova defeito nosso: se o arame do kit também está vazio ali, é falha de exibição do kit. Conferir com raios na malha do kit (aqui, parede externa presente e voltada para fora, no raio do perfil).

- **Musician ClayPotA (pote quebrado deitado) = a torneada do textile ClayPotB, quebrada** (2026-12-12): o kit tem 3272 tris e área 1.3238, a mesma de um componente do JugsTrimOld do textile. É um torno de 24 lados com anéis explícitos. Por fora tem o perfil do ClayPotB; por dentro tem a parede própria, mais fina (meridiano completo seguido pelas arestas num ângulo intacto, 135°). Para medir uma peça quebrada: (1) ache o eixo pelo disco do pé (SVD dos vértices a menos de 4 mm do t mínimo); (2) leve cada vértice para (θ, q), onde q é a posição ao longo do perfil; (3) o domínio é a união das faces de superfície nesse plano. Nas áreas intactas há duas camadas de triângulos; os furos do domínio são a quebra. Perto do eixo a união deixa costuras falsas, então use célula inteira onde ela não toca nenhum furo e CDT (shapely `constrained_delaunay_triangles`) só nas células cortadas. A espessura da quebra é o contorno externo do furo costurado ao interno. Faça essas faces com os dois lados, porque nenhum lado é "fora" numa faixa torcida. Antes de costurar, divida o contorno onde ele cruza a grade (θ a cada 15°, q inteiro): as células cortadas da superfície têm esses vértices, e sem eles ficam frestas finas (filetes magenta). Ponto em 3D: bilinear entre os 4 cantos da célula (os quads planos do kit). Fica em `MU_BROKEN` + `meshKitBroken` (scratchpad mu/brokenpot.py, brokenpot2.py).

- **Musician ClayPotsB (Potes de barro B) = caixote + pote F + uma jarra com alça** (2026-12-12): o pote do grupo é o ClayPotF só transladado (vértices iguais a 0,14 mm; pé em 15,7066 0,3299 5,3797), então entra pelo `MU_POTS` com o perfil exato de F. Ele era uma casca no `MU_SHELL`, e o anel em cima do caixote (dois itens W 'O') não existe no kit (a tampa é plana, y 1,95–2,03). A jarra é um torno de 48 lados (meridiano completo seguido pelas arestas) e o bico é a mesma grade puxada para fora. O deslocamento do meridiano do bico menos o do meridiano comum vai do ponto 21 ao 36 e multiplica por um peso por passo da grade (1; 0,893; 0,619; 0,30; 0,057). Calcule o passo como `round(Δθ/7.5)`, nunca `round(Δθ)/7.5`: o segundo dá um índice fora da tabela num dos lados e uma coluna inteira vira NaN (apareceu como uma faixa magenta). Alças: corte de plano perpendicular à linha central em cada estação (a laçada do corte mais perto da estação, amostrada por raios a partir do próprio centro, num referencial levado ao longo da linha), em lugar das camadas do grafo, que perto da tampa não são seções.

- **Musician CratesA (Caixotes A): o pote coberto é o do ClayPotsA, girado 335°; a ânfora é nova** (2026-12-12): o pote, o pano e as três cordas casam com os do ClayPotsA por um mesmo giro de 335° em torno do eixo (0,2 mm; 0,45 mm; 0,18 mm). Um teste só com o pote dá também 155°, porque o torno é simétrico; a peça sem simetria (o pano) é que decide o ângulo. Por isso `MU_POTS` aceita um 4º campo, yaw (em graus, no sentido de atan2(z, x)), somado ao a0 do torno, e `meshKitLids` aceita `at` com yaw próprio e as cordas da cópia. Ânfora: torno de 32 lados com eixo em (3,2138, 19,748). Um primeiro histograma de fase arredondado a 0,1° indicou anéis desencontrados, mas a mediana por anel mostra a mesma fase (3,29°) em todos. Quando a cadeia por um meridiano falha, monte o perfil anel por anel (raio, altura e fase de cada um), ordenando os anéis pela ligação entre eles nas arestas da malha. Os dois anéis finos do ombro são tornos de um perfil fechado de 12 pontos. Alças em forma de orelha: corte por planos que giram em torno do centro do arco (círculo ajustado no plano radial da alça); as camadas do grafo, partindo de um canto, não são seções.

- **Flauta do CratesA = torno oco de 32 lados, inclinado** (2026-12-12): o eixo sai pelos centros dos anéis (círculos ajustados por anel, depois SVD dos centros): (0; 0,9397; −0,342). O meridiano é uma volta fechada, sem pontos no eixo: borda da campana, parede de fora, borda do bocal, parede de dentro. Para o torno a volta precisa ir pela parede de fora primeiro; no sentido contrário a peça sai do avesso, toda magenta. Fase pelo `addAlong` com o eixo quase vertical: u_addAlong = X × a, ou seja, o oposto de u = a × X; com isso a0 = −ph.

- **Face magenta num caixote = corte de item 'X' fora de ordem** (2026-12-12): o loft liga o ponto i de um corte ao ponto i do seguinte. Se os pontos de um corte não estão em ordem de giro em volta da linha da peça, o polígono se cruza e as faces torcem, aparecendo como uma linha magenta ao longo da borda. Para achar o item: raios pela câmera através dos pixels magenta (`pp/magray.mjs` + `mu/rayhit.py`). Varredura geral: `mu/xscan.py` (só 6 itens no prédio todo: CratesA 296, 332, 370; CratesB 196; ClayPotsB 104, 140). Correção: ordenar cada corte pelo ângulo no plano perpendicular à linha e girar o início de cada um para casar com o corte anterior. A peça redonda em cima do caixote do CratesA é um aro de madeira (dois tornos de 32 lados com corte retangular), não um anel 'O' de poucas facetas. Comparação de superfície kit × nosso por amostras: `mu/cover.py` (ela ainda não lê tornos nem anéis 'O', e acusa esses itens à toa).

- **Buraco numa porta = tábua do kit partida em dois itens 'X' com fresta** (2026-12-12): no DoorD, uma peça do kit (duas tábuas, reta e sem vértices entre y 0,825 e 2,691) virou pedaços com uma fresta de 8 cm. A varredura achou 22 pares alinhados com fresta de 1 a 20 cm nas portas A–E (`mu/gaps.py`). Para cada par, um teste de dentro/fora no meio da fresta (paridade dos cruzamentos de 3 raios contra a malha de madeira do kit, `mu/gaps2.py`) separa os casos: 17 têm madeira do kit dentro e foram fechados, estendendo o último corte do pedaço ao longo da sua linha até o seguinte (+2 mm); 5 são frestas de verdade e ficaram.

- **Ao fechar frestas, testar o material da própria peça** (2026-12-12): das 17 frestas fechadas nas portas, 4 (DoorA 7 e 8, DoorB 12, DoorC 12) eram de peças de metal ('G'): pinos atravessando a tábua. O teste de dentro/fora tinha usado só a madeira do kit, e o meio da fresta caía dentro da tábua, por isso deu positivo. O metal do kit fica a 2,4 cm dali, então as extensões foram desfeitas. Teste com o material da peça. Também: as tábuas das portas A, B e C saem do código da casa (workbench.js, a partir da linha ~524), não de MU_OB. Comparação de profundidade frente/verso, kit × nosso, em grade de 4 mm: `mu/depthcmp.py` (só lê MU_OB; imagem em rc/depth_<grupo>.png).

- **Harpa do DrumsC refeita a partir dos componentes do kit** (2026-12-12): a harpa fica deitada no chão. O braço é um X de 16 raios com 76 cortes (`mu/harp2.py` + `mu/harp3.py`). Três lições do braço:
  - Cortes em quantis de vértices se amontoam onde o kit é denso (perto do encaixe da vareta) e embaralham os anéis. Espaçar os cortes por igual no comprimento da linha central.
  - Numa ponta arredondada, o plano perpendicular à linha suavizada falha: manter fixa a última tangente e cortar em passos de cosseno até 98,5% da ponta.
  - As cordas, a vareta e as cravelhas são prismas do kit tirados direto dos vértices. As cravelhas são oitavadas com ponta chanfrada até um quadrado; esse anel menor é espalhado sobre o maior por proximidade. As voltas de corda e os nós são tubos fechados (28 cortes por ângulo em volta do centro, primeiro anel repetido no fim).
  
  Volumes que não existem: dois. Uma caixa R B de 37 × 67 × 157 cm ao lado do tambor, e uma peça plana R L vertical na lateral do tambor 1; ali o kit só tem o anel de corda em y 0,32. Para provar, mede-se a distância das amostras da peça até a malha do kit por perto (mediana 2,4 cm na peça falsa, 1 mm na boa).

- **Harpas A–D = a harpa do DrumsC** (2026-12-12): no kit é a mesma harpa (2.284 triângulos de madeira e 3.648 de corda). `mu/harpg.py <grupo>` acha os componentes pelo número de triângulos (2152, 30, 12, 16, 448) e o material; depois `harp2.py` + `harp3.py` medem cada cópia no lugar. Os extras: na HarpA, o aro de madeira do caixote (mesmo perfil de MU_CR_HOOP, 1,0246 mais baixo; `meshKitCrateHoop(mb, c)`); na HarpD, a haste de metal (item G T, que já confere). Dois ajustes no braço:
  - Corte extra a meio caminho quando o tamanho da seção muda mais de 8% entre dois cortes (até 4 vezes), para o ombro do corpo não virar rampa.
  - Um anel isolado que foge mais de 9 cm da média dos vizinhos, quando eles não acompanham, vira essa média.
  
  Limite: a seção do corpo tem a cavidade aberta em cima, e os raios a partir do centro só pegam o contorno externo. A cavidade sai fechada, e no ombro fica uma pequena aba.

- **Cavidade da harpa: seção em U medida pelo próprio contorno** (2026-12-12): raios a partir do centro não seguem uma seção em U. Em `mu/harp4.py`, cada corte é refeito entre duas quinas de cima (argmax de altura ∓ 0,5·lateral, com o "cima" = normal do plano em que o braço deita): 16 pontos por fora, passando pelo fundo, e 14 por dentro, descendo na cavidade. Numa seção maciça, o "dentro" é o próprio topo, e a mesma ordem vale no braço todo. O critério para pôr corte extra passou a ser o comprimento do contorno, para pegar as paredes do fim da cavidade. Vai com H1 (tampas nossas, em leque).
  Mudanças no loft X do workbench, afetando todas as peças X:
  - Com H1, cada quadra se orienta pela própria normal e pelo sentido de giro do anel em volta da linha local (C0[s]→C0[s+1]), não mais pela comparação com a corda inteira; uma parede perpendicular à linha deixava esse teste indeciso.
  - A tampa de cada ponta aponta pela direção local da ponta.
  Auditoria dos 17 grupos com X côncavo ou curvo: pixels idênticos aos do workbench antigo.
  Na ponta chanfrada do pescoço, o último corte (a 98,5%) saía achatado e a tampa em leque virava; os cortes das pontas param no penúltimo.

- **Gongo medido peça por peça** (2026-12-17):
  - **Disco:** torno de 64 lados em volta de um eixo paralelo a x, `MU_GONG` + `meshKitGong` (`mu/gong.py`). Nem todos os anéis de vértices estão na mesma fase, então o meridiano sai de um corte por um plano que contém o eixo (metade +z), não da cadeia de vértices. Com `addAlong` no eixo [1,0,0], o ângulo local = atan2(y−cy, z−cz) − 180°.
  - **Ganchos:** tubos de 8 lados abertos numa ponta. Os anéis exatos saem por camadas da malha, a partir da borda aberta. O último "anel" é o vértice central da tampa plana: removê-lo, senão as quadras dele ficam sem lado e aparecem magenta.
  - **Orelhas e enrolamentos de corda:** laços fechados; os enrolamentos têm várias voltas, ~1,5 m de corda numa caixa de 17 cm. Linha central de tubo (`mu/tubeaxis.py`): de cada vértice, um raio para dentro até a parede oposta, o centro na metade; os centros agrupados em 8 mm, encadeados pelo mais próximo, suavizados e espaçados a 1,5 cm; depois cortes perpendiculares. Nas cordas, a separação por arestas curtas não funciona: a malha é torcida, com vértices de valência 5 e 7.
  - **Cordas retas:** prismas de 12 lados.
- As ferramentas da pasta temporária se perderam numa limpeza (12–17/dez): o render de 4 painéis é o `tools/kitlab/compare_quad.mjs` do repositório, e o `puppeteer-core` precisa estar instalado onde o script roda.
- **Nós de corda do gongo, anéis exatos** (2026-12-17): estimar a linha central por raios internos (`tubeaxis.py`) deixava os enrolamentos irregulares. Os tubos do kit guardam os anéis na própria ordem dos vértices do arquivo: grupos de 8 nas cordas, 45 anéis; de 12 nas orelhas, 24 anéis. Três armadilhas:
  - Os dois primeiros grupos misturam dois anéis. Separar pela vizinhança: quem toca o último grupo é o anel 0, quem toca o terceiro é o anel 1.
  - Dentro do grupo, os vértices não vêm em ordem. Ordenar cada anel pelas próprias arestas, depois virar e girar o início para seguir o anel anterior.
  - Não reordenar os anéis pelo centro mais próximo: as voltas do nó se tocam, a ordem se embaralha e aparece magenta. A ordem do arquivo já é a sequência.
  Resultado: 0 px magenta em 10 vistas (`mu/gong4.py`).
- **Almofadas B medidas** (2026-12-17, `mu/pillowb.py`): cada peça cortada em seções perpendiculares ao seu eixo principal, com estações mais juntas nas pontas (espaçamento em cosseno).
  - **Bastão e travessas** (seção convexa): raios a partir do centro da seção.
  - **Barco** (oco, área/casco ≈ 0,33): os raios perdem o oco, porque pegam a interseção mais distante. Em vez disso, o contorno é reamostrado por comprimento a partir da quilha (o cruzamento mais baixo da linha do meio). As tampas são triângulos nossos (H1), feitos por recorte de orelhas.
  - **Almofada:** os raios a partir do centro escalonavam a costura do canto. Reamostrar o contorno por comprimento, como no barco, a deixou lisa.
  - Resto: no casco do barco, a reamostragem uniforme não segue as quinas do kit. A forma bate com o kit, mas o sombreamento sai quadriculado perto da popa.
- **Tapete A medido** (2026-12-17, `mu/ruga.py`):
  - **O pano:** cloth G de 65×65 nós sobre o próprio retângulo do kit (4,59 × 2,53 m, girado ~40° em relação ao antigo, que também era maior). Cada nó tem a altura da folha naquele ponto, tirada dos triângulos dela. Os nós logo fora da borda ondulada recebem a altura do vizinho mais próximo.
  - **As três almofadas:** cortadas de canto a canto, entre os dois pontos mais distantes. Na almofada inclinada, o eixo principal seguia uma aresta, e os cortes pegavam a parede lateral de uma vez: o perímetro saltava de 1,2 para 2,3 m.
  - **A malha do kit atravessa a si mesma** numa dobra funda da almofada inclinada. Os cortes ali se cruzam, e as paredes da dobra se cruzam também entre dois cortes, o que aparece como rasgo magenta. Detecção automática: anel que cruza a si mesmo, ou quadra com normal contra a de duas vizinhas. Esses anéis, mais os vizinhos (±3 e ±1), viram a interpolação dos bons por estação.
  - **Cuidado no localizador de raios:** o y da tela cresce para baixo (yn negativo para cima). Com o sinal trocado, ele apontou anéis errados.
  - **Nos cantos:** contas medidas por seções, franjas como placas P pelo próprio contorno.
- **Peças repetidas dos tapetes** (2026-12-17, `mu/rugs.py <Grupo> --apply`): Tapete A e B, Tapetes A, B e C e Almofadas B.
  - **O que é tratado:** almofada (pano fechado, CarpetTrim/TentPattern), pano (CarpetTrim com borda, chato), conta (Decals fechada) e franja (Decals aberta). Tenda, madeira, pedras, cordas e metal ficam como estavam.
  - **Almofadas simples, por pedido:** 32 pontos por corte e 20 cortes, só o volume. As dobras que se cruzam continuam interpoladas.
  - **Substituição:** cada peça nova troca os itens antigos do mesmo tipo com centro dentro da caixa dela (+5 cm). Velas (M) nunca contam como almofada: o centro da vela da tenda (Fw M) cai dentro da caixa de uma almofada e ela sumia. O pano troca o G antigo, ou a vela M cujo contorno cabe na caixa dele.
  - **Grade do pano:** alinhar pelo menor retângulo da borda, não pelo eixo principal. Nos panos simplificados (Tapetes A, B e C), o eixo principal sai ~38° fora e a borda fica serrilhada. Nós vazios só recebem altura de um vizinho direto; os demais ficam null.
  - **Tamanho:** 47 almofadas a 96×64 levaram o build de 10,7 para 18 MB.
- **Tapetes A, B e C sem volumes antigos** (2026-12-17):
  - **Repetições achadas por assinatura** (`mu/sig.py`: material, triângulos, borda, extensões a 5 cm, em todos os grupos do kit):
    - harpa deitada = Harpas A–D e Tambores C (simplificada aqui);
    - barco e bastão = Almofadas B e Tambor A;
    - haste de metal = Harpa D, Caixotes A e Mesa.
  - **Trazidas prontas** (`mu/transfer.py` + `mu/bring.py`): a peça do kit de origem encaixada na de destino por registro rígido. O início é o PCA; testam-se as 4 viradas próprias dos eixos (sem espelho); depois ICP. A mesma transformação move os nossos itens. Distância média do encaixe: harpa 1,7 cm, barco 7 mm, bastão 2 mm, haste 4 mm. Caem os itens antigos com centro na caixa de algum item novo (+5 cm), exceto panos (chave F, M ou G).
  - **Pedras:** medidas por seções (sem repetição em outro grupo).
  - **Panos de tenda** (`mu/tents.py`): vela M de 48×40. Cada linha é perpendicular ao menor retângulo do pano e vai de uma borda à outra do contorno. A borda sai exata, sem o serrilhado de uma grade G recortada.
- **Tábuas B: uma peça só** (2026-12-17, `mu/planks.py <Grupo> --apply`). No kit é uma peça de três tábuas juntas, com sulcos. Eram três itens nossos emendados (X, S, X), com costura no pé. Agora é um X de 64 pontos por 32 cortes, com o contorno reamostrado pelo comprimento, o que guarda quinas e sulcos.
  - **Pontas cortadas em diagonal:** o último corte pega só parte da seção, com os sulcos fora do lugar. As quadras desse trecho ficam viradas contra as do trecho de dentro, e isso não aparece na comparação com as vizinhas laterais. Esses anéis da ponta caem, e a tampa é refeita no anel seguinte.
  - **`ears()`:** todo triângulo sai com o giro do contorno, inclusive os do caso de reserva.
- **Tábuas A e B: medição** (2026-12-17, `mu/devi.py <Grupo>`: distância de superfície nos dois sentidos, por faixa do comprimento). O corpo ficou a 3–5 mm do kit, e a média abaixo de 1 mm. O erro está todo nas pontas: o canto mais longo do corte inclinado ficava fora do último anel. Com 64 cortes em vez de 32, os anéis apertam nas pontas pelo espaçamento em cosseno, e o pior erro caiu de 24 para 14 mm (A) e de 43 para 21 mm (B).
  - **Não funcionou:** voltar à última seção cheia e levar cada ponto por um raio até a face da ponta do kit. As pontas do kit são quebras irregulares, não um plano, e o erro piorou (A: 44 mm).

## Pirâmide em construção (BldgLgPyramidConstruction_A), início em 2026-12-17

- **Malha do kit completa antes de medir.** A primeira exportação tinha sido reduzida a 12,7 % dos triângulos para caber no orçamento de 400 mil. Reexportei inteira com `kit_mesh.py ... BldgLgPyramidConstruction_A --budget 100000000`: são 3,1 milhões de triângulos, só no disco local. No Kit Lab, a entrada do prédio carrega apenas as peças da sua lista (`kitKeys`), e não o asset inteiro.
- **Medir em outro asset:** `KIT_ASSET=<asset>` no ambiente de `kit_pieces.py`. Sem a variável, vale o Músico.
- **Peças já prontas noutra cena.** Comparei no Blender o número de vértices e o tamanho de cada objeto. Banco (2×), banquinho (2×) e potes A, B e D são a mesma malha de itens do Músico. Encaixam por Kabsch com erro de 0,04 mm e diferem só por deslocamento e giro, então ficaram em `PC_REUSE`, que reaproveita o modelo do Músico movido.
- **Blocos de pedra (A–D): 81 peças de apenas 6 tipos.** As cópias encaixam no seu tipo com erro de 0,07 mm, aplicando Kabsch aos triângulos na ordem do arquivo. Cada tipo é medido uma vez (`pc/py/blockgrid.py 0.6 --cos`): uma grade sobre as faces da caixa do bloco, mais densa nas quinas, e cada ponto levado por um raio do centro até a superfície do kit. O erro médio fica entre 2 e 7 mm, com picos de 5 a 11 cm nas lascas.
  - **A caixa vem das faces, não do PCA.** Num bloco de seção quase quadrada, o PCA gira os eixos à toa, e a grade deixa de cair nas quinas (o erro chegava a 59 cm). Girar cada par de eixos até a menor área resolveu.
  - **Normais:** soma das faces vizinhas a até 25°. Assim as faces planas ficam lisas e as quinas continuam vivas.
- **Bloco no trenó A/B** (`pc/py/sled.py <mu> <out> <Grupo>`): bloco, gaiola de 8 vigas, 32 escoras, a amarração, o anel da frente e a corda de puxar. O A e o B têm o mesmo bloco (Kabsch, 0,05 mm), mas as escoras de um lado têm inclinações diferentes; por isso cada grupo é medido inteiro no seu lugar.
  - **Escoras de 8 lados:** os 8 pontos de cada ponta não vêm em ordem no arquivo. Ordená-los pelo ângulo e alinhar a segunda ponta com a primeira (giro e sentido) zerou 2.800 px de magenta.
  - **Cordas abertas:** os primeiros "anéis" do arquivo são as duas pontas misturadas, o que abria um buraco na amarração. Os anéis passaram a ser tirados pela topologia: distância em arestas a partir do laço da ponta. O anel fechado, sem borda, continua na ordem do arquivo.
  - **Vigas cortadas em seções:** a quadra da ponta torcida, com os dois triângulos virados um contra o outro ou contra a quadra de dentro, não aparecia no teste das tábuas. O teste agora olha triângulo por triângulo, e o anel da ponta cai.
  - **Auditoria por tipo de peça:** `look2.mjs <id> <câmeras> block|beam|peg|R` liga o filtro de depuração `__pcOnly` e mostra quem faz o magenta.
- **Andaime C** (`pc/py/members.py <mu> <Grupo> <out>`, em `PC_MEM`): 37 peças do kit, que viraram 42 nossas (25 tábuas, 12 peças maciças e 5 dentes de tábua rachada). Medido contra o kit com `pc/py/devi_mem.py`: desvio médio de 1 mm e 2 mm no p90.
  - **Peças maciças** (troncos, postes, calços): cortadas nas estações dos vértices do próprio kit, cada seção com os seus cantos (`polyring`). Os raios em ângulos fixos cortavam os cantos dos chanfros em até 8 cm, e os chanfros do kit mudam de uma estação para outra.
  - **Pontas:** cortar logo depois do vértice mais interno do grupo da ponta. Um corte a 2 mm da ponta atravessa a face final, que se espalha por alguns mm, e a seção sai torta (10 cm de erro).
  - **Calço aberto numa face** (a que encosta no tronco): fechar o laço pela corda da face que falta. Os raios a partir do centro escapavam pela abertura e a seção encolhia.
  - **Tábua com a ponta rachada em dois dentes:** os dentes ficam ligados pela raiz, então formam uma peça só, mas o corte guarda um laço só e abria uma fresta de 18 cm no deck. Tirar os triângulos do dente da peça estraga a face de cima da tábua. O certo é deixar a tábua inteira como está e acrescentar o dente como peça própria, montada dos laços menores nas estações dos vértices.
  - **Reduzir seções** (`thinrings`, 2 mm): conferir contra todos os anéis originais entre os dois que ficam, não só contra os vizinhos que restam, porque o erro se acumula. Peças com menos de 2 m ficam com todas as seções.
  - **Pontas em viés das tábuas:** o último anel inteiro é levado ao longo da peça até a face de corte do kit (`endface`).
  - **O medidor também mente:** o `devi` precisa somar as tampas em leque que o `obbItem` desenha. Nas pontas que o kit deixa abertas (troncos enterrados, postes WoodE), a nossa tampa aparece como desvio de "nosso→kit" mas não se vê.
- **Andaime B/E:** o E é o B girado meia volta em torno do eixo vertical. Como a ordem de arquivo difere (os materiais foram reagrupados), o Kabsch direto falha. O certo é parear as peças pela forma (triângulos e extensões), ajustar pelos centros e refinar com vértice mais próximo: desvio de 0,1 mm. O B é medido com `members.py` (53 peças, média 0,9 mm) e o E sai em `PC_MEM_XF` (fonte, R, t) via `addXf`.
- **Andaime A:** `members.py` sem mudança: 102 peças (64 tábuas, 28 maciças e 10 dentes de tábua rachada), média de 1 mm e 2,8 mm no p90.
- **Andaime D:** 206 peças (121 tábuas, 48 maciças, 20 dentes de tábua rachada e 17 peças torneadas: 7 martelos com cabo e cabeça, e 3 maços). As torneadas (`roundpiece`) usam 48 seções espaçadas em cosseno, cada uma amostrada por 32 raios. Contra o kit dão de 0,7 a 1,2 mm em média.
  - **Estações dos vértices não servem para malha triangulada irregular** (o maço): saem 225 seções tortas. E o agrupamento a 5 mm se encadeia e engole uma cúpula inteira.
  - **Laço externo:** a cabeça do martelo tem o olho, um laço interno. Raios a partir do centro de todos os laços, ficando com o ponto mais distante de cada raio. A ponta do cabo tem a fenda da cunha (duas metades); um laço só perdia metade.
  - **Raio que cai num furo da superfície** (saída do olho): interpolar pelos vizinhos 3 mm para dentro, embaixo da face do cabo que o kit mostra ali. Raio curto só conta como furo em seção quase redonda; numa seção achatada, as faces planas também são "curtas".
  - **Dente de tábua rachada:** procurar só em tábuas. O olho e a fenda também dão dois laços e criavam peças falsas, que brigavam com a cabeça.
- **Rampa de madeira A (e D = A girada 180°):** 156 peças (87 bambus e 69 vigas maciças). Contra o kit: 0,1 mm em 90% dos pontos. A D sai da A pelo `PC_MEM_XF`; o ajuste dos vértices na ordem do arquivo dá erro de 0,1 mm.
  - **Tubo aberto (bambu):** todos os vértices ficam nos dois laços de borda (8 + 8). As seções são esses dois laços, cada um em ordem de volta e alinhados entre si. Não há nada a medir entre eles.
- **Rampa B** (a mesma estrutura da A, mais um monte de 16 tábuas no chão) e **Rampa C** (a mesma estrutura, mais 435 tábuas de piso e 54 dentes de tábua rachada): medidas pelos mesmos métodos.
  - **Marcas em cunha no piso** (gravatas-borboleta "><"): estão na geometria do kit, um vértice afundado uns 3 cm no tampo. O kit 3D as esconde porque usa normais suavizadas; o painel de arame (sombreamento plano) mostra as mesmas cunhas que o nosso. Antes de corrigir uma marca, conferir no arame.
- **Escadas de bambu F–K** (2026-12-18, `pc/py/ladder.py <mu> <Grupo> <out>`): só duas formas. A I é a F girada, e H, J e K são a G girada (Kabsch, 0,1 mm); vão em `PC_MEM_XF`. Cada escada tem 97 peças: 2 montantes, 19 degraus e 76 amarrações. O `members.py` errava aqui (2 cm de média e até 30 cm), porque tratava o montante curvo como bloco e a corda como peça torneada.
  - **Bambu:** tubo fechado de 12 lados com um polo em cada ponta. Os anéis são os vértices à mesma distância em arestas do polo, ordenados pela volta. São os pontos do próprio kit: 0,1 mm.
  - **Corda:** toro fechado (19 × 8), sem borda e sem polo. As quadras saem dos pares de triângulos na ordem do arquivo (a regra da aresta mais longa falha em 8 de 152). Anda-se reto pela grade: a linha maior, e de cada vértice dela um anel menor. As 152 quadras batem uma a uma com as do kit.
  - **O medidor rápido (`devi_kd.py`)** escolhe os triângulos candidatos pelo limite inferior (distância ao centro menos o alcance do triângulo), e não pelo centro mais próximo. Com triângulos compridos (1,7 m nos montantes), o centro mais próximo deixava o triângulo certo de fora e inventava 10 cm de erro.
- **Escadas, nova medição** (com o medidor corrigido): F e G ficam a menos de 1 mm do kit em todos os pontos. Os 5 cm que eu tinha registrado nas cordas eram erro do medidor.
- **Rodas de pisar A e B** (2026-12-18): a A não é cópia da B. As peças são do mesmo tipo, mas mudam de tamanho, e a A tem 11 cordas em vez de 6. Por isso cada roda foi medida inteira: `ladder.py` para as cordas (toros 48 × 8), `members.py` para o resto (com `MEM_SKIP` = as peças já pegas) e `merge.py` para juntar. Contra o kit: 0,4 mm de média e 8 a 12 mm em 99% dos pontos; 0 magenta.
  - **Dentes de tábua rachada falsos:** na roda, o detector do `members.py` ligava pontos de lados opostos do aro e enchia o interior de fios. A roda não tem tábua rachada, e a tábua original fica inteira de qualquer forma; por isso o `merge.py` descarta esses dentes. Para achar a origem dos fios, montei cada tipo de peça sozinho num grupo de teste.
  - **Material pela peça do kit:** o `members.py` chama de madeira toda tábua, e os 30 parafusos de metal saíam como madeira. O `merge.py` repinta cada peça pelo material do kit.
  - **Vigas chanfradas não são prismas nem pilhas de anéis:** as quinas são triângulos. Elas ficam com o `members.py`.
  - **Medidor (`devi_kd.py`) exato:** primeiro os 48 triângulos de menor limite inferior, depois todo triângulo cujo limite inferior seja menor que a melhor distância achada. Sem essa segunda passada, as faces enormes das vigas de 10 m ocupavam todas as vagas e o erro saía em metros.
- **Guindastes A e B** (2026-12-18): cada um traz uma roda de pisar própria, além do braço, das polias, das cordas e do gancho. O pipeline é o mesmo das rodas: B com 300 peças, 1,8 mm de média; A com 349 peças, 0,9 mm. 0 magenta.
  - **Corda pendurada:** é um tubo aberto nas duas pontas. Os anéis saem pela distância em arestas a partir da borda aberta (`opentube`, 31 × 8). O `members.py` a fazia como bloco e errava 2 m.
  - **Pedra pendurada (A):** é um bloco próprio, que não encaixa em nenhum dos 6 tipos já medidos (Kabsch, 3 m de erro). Foi medida como um tipo novo do `blockgrid` (`pc/py/stonepiece.py`, que filtra só os triângulos de pedra) e entrou em `PC_BLOCKS` (tipo 6, `inst.CraneA`), com 5 mm de média. O `merge.py` tira as peças de pedra do `members.py`. O `devi_kd` mede só o `PC_MEM`, então na A o "kit→nosso" sai alto por causa da pedra.
  - **Peças torneadas com flanges planas** (tambor, polias: tubos com polo de valência maior que 16) ficam com o `members.py`. Pelos anéis exatos, as faces planas das flanges ficam perpendiculares à linha da peça, o `obbItem` não sabe de que lado é fora e aparecia magenta (133 px).
- **Galpões A e B** (2026-12-20): o B é o A girado ~93,7° em torno do vertical, só a posição muda (usuário). A ordem dos arquivos difere, então Kabsch em ordem de arquivo e por índice de vértice não serve; casar as peças únicas pela assinatura (material, nº de triângulos e de vértices, autovalores) e fazer Kabsch nos centros: 0,1 mm. Os 6 toldos e as 18 ferragens são a mesma peça, cada um com posição e inclinação próprias (~1,3°): medidos à parte em cada galpão. Corpo em `PC_MEM._ShedBody`, posto por `PC_MEM_XF` (A identidade, B a rotação); toldos em `PC_MEM.BuildingA/B`.
  - **Cascas de barro esculpidas** (malha irregular, valências misturadas, sem grade): novo tipo `N` (pontos nossos na superfície do kit e triângulos nossos, duas faces). Medidor `pc/py/hfield.py`, chamado por `pc/py/shed.py`:
    - partes crescidas a partir do triângulo mais alinhado a um eixo, para os vizinhos com normal·eixo > 0,3; cada parte é um campo de alturas sobre o plano do eixo;
    - alturas amostradas a cada 4 cm nos triângulos do próprio kit; borda pelas arestas de borda do kit (pontas e passo de 0,5 m);
    - Delaunay nosso, crescendo com o pior ponto de cada triângulo até tudo ficar a 1 cm, erro medido na altura (não na mesma coordenada, que conta deslizar como erro).
    - Recusar triângulo nosso que cubra célula fora da parte (máscara dilatada 1 célula) **e** triângulo mais íngreme que a parte (componente no eixo < 0,2): lascas em pé na borda não cobrem amostra e passavam com 0,8 m de erro.
  - O que não deu certo: cortes por planos com reamostragem por arco (2,6 M pontos; um plano paralelo a uma face grande faz o perfil saltar de 0,8 a 19 m) e grade com Douglas-Peucker conjunto (370 mil pontos no telhado). Uma grade regular não comprime calombo irregular; a TIN sim (66 mil pontos no galpão, 3 MB).
  - Cinta das paredes = tubo aberto (`opentube`) que é um anel em volta do prédio: sem tampas (`[[],[]]`), senão o leque do `obbItem` faz um piso do tamanho do galpão (2 m de erro).
  - `K.cls` recebe o nome sem o prefixo `KB3D_AOE_`; com ele, MudDamage cai como madeira.
  - Toldos = grade de quads 33×33 exata (pares de triângulos em ordem de arquivo, andando reto de um canto) -> vela M.
  - Pontas de viga (30 tris, abertas onde entram na parede): o `members.py` fazia bloco com até 21 cm; pelo campo de alturas ficam a 1 cm.
  - Resultado: A e B com 0,6 mm de média nos dois sentidos, p99 ~6 mm; magenta 0 (mas N e M têm as duas faces, o magenta não pega buraco nelas: medir com `devi_kd`, que agora lê M e N).
- **Tendas A e B** (2026-12-20): a A tem quase as mesmas peças da B em escala ~1,46, mais 3 amarras; medi cada uma inteira (`pc/py/tent.py`). B 1,9 mm e A 1,6 mm de média nos dois sentidos, p99 ~7 mm; magenta 0.
  - Exatos pelo `ladder.py`: nós de corda (toros 16×8 e 45×8, na A também 12×8) e o mastro (tubo aberto 7×8, **sem tampas**, como no kit: o leque punha um disco de 7 cm a mais).
  - Cordas de amarra: tubos abertos de 2 anéis de 8 (16 tris), abaixo do limite de 40 do `ladder.py`: `opentube` sem limite para Rope.
  - Estacas: um polo no topo, boca aberta embaixo (enterrada). Anéis pela distância em arestas a partir do polo. O anel do polo repetido como primeiro anel deixa o giro indefinido e a face de cima pode sair virada (magenta): sem ele, e o topo plano fechado por uma tampa do próprio anel (`ears`). A boca enterrada fica aberta, como no kit (uma tampa ali ficava 14 cm fora do kit).
  - Pano (14 856 tris irregulares), disco e calço de madeira: campo de alturas (`hfield.py`, tipo N).
  - Ajustes no `hfield.py`: amostra descoberta é buraco se estiver a mais de meia célula da **borda real** da parte (arestas de borda do kit), não da máscara erodida: uma tira estreita não tinha miolo e ficava um furo de 9 cm no pano; partes com menos de 50 triângulos usam grade de 2 cm; uma dobra de 1-2 triângulos planos (pequena demais para amostrar) entra pelos seus cantos. Juntar essas dobras a uma parte vizinha piorou (a sobreposição abre buraco): não fazer.
  - `exec` do preâmbulo do `ladder.py` redefine `M, G, OUT`: guardar a saída em outro nome antes.

## Cozinha (FirePitA) — 2026-12-20
- Antes de medir, procure a peça já medida: casar por peça (assinatura material+tris+verts+autovalores, depois Kabsch nos vértices, ICP se a ordem diferir). 61 de 198 peças (158 mil tris) eram do Músico movidas; `PC_MUXF` desenha o item do Músico recortado por peças inteiras soldadas (caixas) e movido por R,t.
- Cuidado com a duplicata: o jarro do Músico já traz a alça; a alça do kit, peça separada, ficou manchada (desenhada duas vezes). Tirada da medição.
- Campo de altura só serve para lâminas (panos, tapetes). Em peça fechada as costuras entre partes vazam.
  - Bloco estrelado (pedra, tora): raio a partir do centro, crescido guloso nas direções (Delaunay esférica por projeção estereográfica). ~90 pontos por pedra de 218 vértices.
  - Demais peças (gancho, alças, panela, jarros ocos, abertos com borda fixa): colapso de meia-aresta por quádrica, cada colapso aceito só se os pontos do kit da região e 4 pontos de cada triângulo novo ficam a 1 cm. Fechado e econômico.
  - Tutte esférico colapsa em peça comprida: não usar.
- Validar com 7 pontos por triângulo, não só o centro: poste visto do meio (radial) e triângulo comprido na borda côncava do pano escapam do teste pelo centro.
- Tubo exato cuja peça no kit é fechada leva tampas (ears); toro não.
- Resultado: 1,2 mm de média nos dois sentidos, máximo 10,5 mm, 0 magenta em 8 vistas.

## Base da pirâmide (BuildingC) — 2026-12-20
- 410 pedras e só 73 formas: medir cada forma uma vez e pôr as cópias por Kabsch (1 mm). Forma com a mesma assinatura que não casa rigidamente abre tipo novo (o blockgrid abortava).
- A grade de raios (blockgrid) serve para blocos quase cúbicos, não para lajes longas esculpidas: 1 m de erro e 4× os triângulos do kit. O colapso de arestas (decim.py) deu 0 mm nas faces planas e 84 mil tris contra 125 mil.
- `PC_INST` no workbench: tipos (itens N) construídos uma vez e copiados por addXf.
- Resultado: 0,1 mm de média, máximo 8 mm, 0 magenta.

## Guindastes A e B: o pegador (2026-12-20)
- As tenazes do pegador (barras de 3 anéis de 4, uma ponta fechada) tinham ficado cortadas em seções e perderam as pontas: até 21 cm, e um vão visível entre a argola e a barra. Refeitas exatas pelos anéis do kit (pc/py/tongs.py), 0,3 mm.
- Lição: a média baixa esconde isso. Checar por peça do kit o vértice mais longe do nosso (pc/py/devi por peça), não só a média do grupo.

## Tendas do obelisco (2026-12-20)
- Mesmo número de triângulos não quer dizer mesma tenda: o pano trocou de material (outra ordem no arquivo) e as ancoragens mudaram de lugar (A: 6, B: 8). Casar peça a peça ignorando o material, achar R,t pelos centros das peças únicas, e separar o que coincide (corpo) do que não (ancoragens).
- O corpo da tenda da pirâmide virou `_TentBody`; cada tenda o copia por `PC_MEM_XF` com a lista dos itens que tem de fato (4º campo). Só as ancoragens foram medidas de novo.
- **Rodas de pisar do obelisco A–E** (2026-12-20): as peças são as mesmas das rodas da pirâmide, mas a roda é 1,36 × maior (aro de raio 3,72 m contra 2,74 m) e os 6 aros estão espaçados de outro jeito. Por isso não é cópia movida e foi medida de novo, com a receita das rodas da pirâmide.
  - **Roda B:** medida inteira pela receita da pirâmide (`ladder.py` para as cordas 48 × 8, `members.py` para o resto, sem as pontas soltas).
  - **Corpo:** as 5 rodas têm o mesmo corpo (192 itens, `PC_MEM._ObWheelBody`), copiado em cada uma por `PC_MEM_XF`. Só as cordas mudam (6, 10, 9, 10 e 12), e são medidas por roda (`PC_MEM.ob_HamsterWheel*`).
  - **Encaixe:** a roda é simétrica, então quase nenhuma peça é única e o Kabsch em peças únicas falha. Usei RANSAC em trios de centroides com a mesma chave (tris, vértices), com teste de distâncias (`pc/py/rigidfit.py`); qualquer rotação 3D.
  - **Teste de item copiado:** não pode ser a distância ao vértice do kit, porque os itens do `members.py` não ficam nos vértices. O certo é ver se cada peça do kit do destino tem todos os vértices iguais (até 1 mm) aos da origem movida (`pc/py/skipcopied.py`).
  - **Resultado:** média de 0,3–0,4 mm, p99 de 8 mm; magenta 0 em 6 vistas × 5 rodas.
- **Rampa de madeira do obelisco (WoodWalkup, 2026-12-20):** passarela de 114 m, 134 mil triângulos, 1706 peças (938 de madeira e 768 pregos). Usa as tábuas e vigas da rampa C da pirâmide, mas em outra montagem: não há módulo para copiar (`pc/py/multifit.py` não achou nenhuma cópia rígida).
  - **`members.py` não serve aqui:** deu 1,8 mm de média, mas 1654 de 1706 peças tinham algum vértice a mais de 1 cm, e as longarinas de 31 e 80 m erravam até 14 cm. As pontas em cunha saíam curtas, com uma face virada, e ainda sobrava um JSON de 12 MB.
  - **Madeira inteira pela via da cozinha** (`tent.py`, dizimação por peça, `--tol=0.005`): 0,1 mm de média nos dois sentidos, p99 de 3 mm, 1,5 MB. Para peças de poucos triângulos e cantos vivos (tábuas, vigas), a dizimação conferida vence o ajuste por anéis.
  - **Pregos:** 2 formas × 384, medidas uma vez cada (`basetypes.py WoodWalkup Metal`, 1,8 mm) e postas por `PC_INST.ob_WoodWalkup`. O `members.py` não os pegava.
  - **Conferência peça por peça:** a versão rápida é `pc/py/perpiece2.py`, que mede todos os vértices de cada peça só contra os triângulos nossos cuja caixa toca a dela. Amostrar 16 vértices por peça (`perpiece.py`) foi lento e deixou passar defeitos.
  - Magenta 0 em 7 vistas.
- **Guindaste de madeira do obelisco (WoodenCrane, 2026-12-20):** torre de 74 m, 237 mil triângulos, 2108 peças. Não há cópia rígida de nada da pirâmide (`multifit.py`). Foi medido pela mesma via da rampa:
  - **Exatos pelo `ladder.py`:** 486 cordas (toros 19×8, 20×8 e 48×8) e 46 bambus (tubo de 12 lados, com tampas).
  - **Madeira (244 peças):** `tent.py`, dizimação com `--tol=0.005`; 2 delas saíram como estacas.
  - **Metal (1332 peças, 14 formas):** `PC_INST.ob_WoodenCrane`.
  - **Resultado:** nosso→kit p99 de 0,7 mm e máximo de 4 mm. Kit→nosso médio de 0,5 mm; os pontos piores (até 27 cm) são todos de metal, que está nas instâncias (0,0 mm). O `perpiece2` deu madeira e cordas a menos de 1 cm em todos os vértices. Magenta 0 em 7 vistas.
- **Topo das tendas (correção, 2026-12-20):** o pano medido por casca (`hfield.py`, tipo N) tinha buracos e faces soltas no chapéu do mastro, onde o pano dobra quase na vertical: a casca vê a superfície como altura e o corte (`trim`) jogava fora triângulos da dobra. Afetava as 4 tendas, porque as do obelisco usam o corpo da TentA da pirâmide movido.
  - **Correção:** o pano medido por dizimação da própria malha do kit (`pc/py/cloth.py`, `--tol=0.003`): a topologia do kit fica, e não há buraco possível. TentA 4942 pontos (antes 4782), TentB 4662 (antes 2731). Magenta 0 em 5 vistas do pico de cada tenda.
  - **Regra:** pano com dobra forte (mastro, prega, borda virada) vai por dizimação, não por casca. A casca só serve para folha quase plana.
- **Objetos pequenos dos dois prédios (2026-12-20):** 79 grupos (22 do obelisco e 57 da pirâmide: caixotes, pilhas de lenha, tapetes, fogueiras, sacos, potes, escadinhas...), 23.113 peças. Medidos por uma **biblioteca de formas**: cada forma de peça medida uma vez só, no primeiro grupo em que aparece, e cada peça vira [forma, rotação, translação].
  - **No workbench:** `PC_LIB` tem 343 formas (itens comuns) e `PC_LINST[chave]` guarda as peças do grupo. As chaves são `ob_<Grupo>` para o obelisco e `<Grupo>` para a pirâmide.
  - **Tipagem** (`pc/py/libtype.py`): eixos PCA, 4 inversões de sinal e 24 giros quando dois eixos empatam, depois 3 iterações de Kabsch nos vértices mais próximos. A peça é aceita se todos os vértices ficam a menos de 1 mm.
  - **Medição dos representantes:** `ladder.py`, depois `tent.py --tol=0.002 --decsheet`, depois `libitems.py`. Os dados ficam em `pc/lib2`, e a injeção é feita por `pc/py/libinject.py`.
  - **Resultado:** do kit para o nosso, o pior ponto fica a 4,7 mm, e a média vai de 0,0 a 0,3 mm. Os 4 painéis batem nas amostras (sacos, tapetes, caixotes).
  - **Erros que custaram tempo:**
    - O `ladder.py` não tinha `ears`.
    - O `tent.py` quebrava com uma parte de casca vazia.
    - O `tent.py` reescreve `sys.argv` no começo, então a opção nova precisa ser lida antes disso.
    - A casca é lenta e rasga nas dobras: os sacos chegavam a 8 cm de erro e ficaram em 3 mm com dizimação.
  - **Pendente (cor):** a forma leva a classe de cor do grupo onde apareceu primeiro (sacos verdes, pote vermelho). Fica para a etapa de cores.
- **Doca (Dock A, `BldgSmDock_A`, 2026-12-22):** 61 partes, 12.575 peças, 2,41 milhões de triângulos. Exportei a malha inteira (`kit_mesh.py --budget 100000000`) e medi tudo pela biblioteca de formas, que foi de 343 para 1.991 formas; o resto veio da pirâmide e do obelisco.
  - **No workbench:** `DK_XF` (centro -189,35949, -71,90284), `DK_ST` com 21 estruturas e `DK_OB` com 40 objetos pequenos. As chaves são `dk_<Grupo>`.
  - **Mais rápido:** `pc/py/libpar.sh` roda a tipagem em fila (uma só `lib.json`) e a medição e a conferência em paralelo.
  - **Três defeitos achados e corrigidos:**
    1. **Tipagem só por vértices:** uma caixa sem uma face (tábua do convés, 8 vértices e 10 triângulos) casava girada 180°. Os vértices batem, mas a face que falta vai para cima: o barco tinha um buraco de 6,8 cm. O `perpiece2` não pega isso, porque confere só vértices; o `devi` pega, pelos pontos do kit. A peça vira forma própria (`pc/py/ownshape.py`).
    2. **Tábuas tortas e vigas de 4 lados medidas como tubo exato** (`ladder.py`), com erro de 1 a 5 cm. Foram medidas de novo pela dizimação da própria malha (`fixshapes.py` e `decreps.py`, guardadas em `lib2/fixed.json`, que o `libitems` aplica por cima).
    3. **Aro de buraco medido como tubo:** os anéis têm o mesmo centro, então o lado da face (escolhido pela direção de ponta a ponta) sai errado e aparece magenta. Na injeção, o tubo curto vira malha N, desenhada dos dois lados (`libinject.py`, `x2n`).
  - **Para achar um desvio:** os piores pontos do `devi`, depois a distância até os **triângulos** dos itens (até os vértices engana em tábua comprida), e daí o item, o rótulo e a forma.
  - **Resultado:** todos os grupos ficam abaixo de 7,6 mm (máximo), com média de 0,0 a 0,1 mm.

## Cores do Dock A: medidas nas texturas do kit, em material parado (2026-12-22)
- **BARK e ALLOY se movem na cena** (sh_scene.js, linhas 98-104): material 7 (BARK) balança com o vento como as árvores; material 8 (ALLOY) gira/flutua como as embarcações. Madeira e metal de prédio não podem usar esses materiais. As peças com cor medida usam PLASTER com `eb = KITC` (240) e `ea` = índice em `KIT_PAL`; ao levar para a cena, o sh_scene.js precisa aprender esse código (hoje só o viewer.js do Lab o conhece).
- **Cor de cada peça medida, não por classe:** os materiais do kit ligam a basecolor direto ao BSDF (sem tinta). Os "Atlas/Trim" (AtlasProps, JugsTrim, CarpetTrim, RocksTrim, WoodHeartwoodAtlas) têm muitas cores numa textura: a média do atlas não serve. Por isso: UVs por triângulo exportados do Blender (pc/py/kit_uv.py, na ordem do kit_mesh.py) e a basecolor amostrada nos cantos e no centro de cada triângulo, pesada por área e opacidade (pc/py/labcols.py -> lib2/<grupo>.cols.json). libinject.py agrupa as cores numa grade de 0,03 (212 cores) e põe o índice como 4º campo em PC_LINST.
- **O painel "kit 3D" do Lab não é a cor do kit:** ele pinta por classe (ex.: FabricTentB vermelho, mas a textura é bege). Para conferir cor, renderizar o kit texturizado no Blender da mesma câmera do Lab (pc/py/kit_shot.py).
- **Pendente:** palha (PalmThatch, 72% opaca) e rede de pesca (FishingNet, 27% opaca) são recortes por opacidade; aqui saem lençóis sólidos. Faixas e padrões dentro de uma peça (casco pintado, tendas listradas) viram uma cor média: isso é textura, ainda adiada.

## Fruit Dealer A (2026-12-22)
- **Exportar o kit inteiro antes de medir:** a malha antiga do Fruit Dealer estava reduzida a 27% (kit_mesh.py sem --budget). Reexportado com `--budget 100000000` (1.471.980 triângulos) e os UVs (kit_uv.py).
- **Mesmos defeitos do Dock, mesma correção:** madeiras tortas medidas como tubo reto de 2 anéis (Lona 84 mm, Prédio 45 mm, telhado B 33 mm) e lâminas de barro do prédio (6-9 mm) -> medidas de novo por decimação (fixshapes.py/decreps.py). Todos os grupos <= 4,5 mm.
- **Procurar o pior ponto nos dois sentidos:** perpiece2 (vértices do kit) não achou nada na Lona nem no telhado B; o erro estava do nosso para o kit. devi_kd lista os itens piores ("ours->kit worst members").
- **Ponta aberta como no kit:** viga e corda sem tampa no próprio kit (64 = 4x8x2 triângulos); a ponta mostrava o verso (magenta). Vigas de ponta aberta (não corda) passam a ser desenhadas dos dois lados (libinject short()).
- **Paleta maior que 256:** com o Fruit Dealer a grade de 0,03 deu 267 cores; libinject junta os pares mais próximos (pesados pelas peças) até 256 (ea é um byte).
- **Palmeiras = as do projeto** (escolha do usuário, 2026-12-22): `meshPalm` do plants.js, no pé do tronco medido no kit e escalada inteira para a altura do kit (A 18,6 m, B 27,6 m), semente com o tronco mais reto. Mantém BARK/CORE/LEAF: árvore deve balançar. No viewer do Lab as folhas (cartões, mat >= LEAF) não contam como verso (a cena as desenha com cullMode 'none'); no Lab elas aparecem largas porque falta a textura recortada da folha (LT.FROND).
- **Alvenaria rasgada (correção do usuário: "o nosso está suavizado e arredondado"; masonry.py substitui texpaint.py):** duas coisas diferentes. (1) Nas paredes de cima os 22 rasgos são GEOMETRIA: borda recortada, bisel de reboco e tijolo (MudPlasterBrickB) no fundo. Medidos junto com o reboco, numa malha de normais médias, viravam dobras macias e perdiam o tijolo. Medir cada material em separado (os vértices do contorno ficam exatos, sem fresta) e separar as normais acima de 20 graus: medido nas normais do próprio kit (kit_nrm.py: vivas 17% das arestas de 5-15, 65% de 15-25, 100% acima de 50; 98% das divisas de material). (2) Na faixa azulada da base o rasgo é só TEXTURA: regiões de cor com contorno fino, dividindo a malha pela aresta mais longa só onde a cor muda (sem frestas), separadas por matiz antes do tom.
- **Arestas vivas em todas as malhas medidas (pedido do usuário; sharpen.py, rodar SEMPRE depois de libinject.py):** em vez de um ângulo único, ler a normal do kit em cada ponto (os nossos pontos são os do kit) e só dividir o ponto onde o kit divide: a madeira e a pedra ficam vivas, frutas, potes e tecidos continuam lisos. Nos pontos fora do kit (lenhas, corpo do galpão da pirâmide, remedidos pela superfície) vale o ângulo de 20 graus, só em materiais duros. A forma não muda (3548 malhas comparadas, desvio 0).
- **Corte do que não se vê (pedido do usuário, para poupar memória; vis.mjs + cull.py, por último: libinject -> sharpen -> cull, sempre a partir do arquivo SEM corte):** as malhas medidas eram desenhadas dos dois lados, e o avesso de vigas, sacos e potes nunca aparece. Cada triângulo é pintado com um número e olhado de fora (500 direções e mais, também por baixo) e de dentro dos vãos que o ar de fora alcança (preenchimento em voxels); sai o que nunca aparece, por lado, com margem de um anel de vizinhos (as normais dos pontos vistos não mudam). Uma forma repetida só perde o que não se vê em NENHUMA cópia; só conta o que o próprio grupo esconde (nem o chão nem os vizinhos), para cada grupo poder ser usado sozinho. Dados: N, campo 5 = [dos dois lados, só frente] (o resto só avesso); X, campo 7 = paredes e pontas não desenhadas; null = peça nunca vista.
- **Prova do corte por imagem:** a câmera de teste tem de estar no ar livre e acima do chão: o Lab não desenha nada abaixo de y = -0,01, e de baixo do chão se vê o avesso através do fundo apagado (alarme falso de magenta); dentro de um saco ou de uma viga também.
- **Área pequena não quer dizer sem importância:** o tijolo dos rasgos é 0,5% da parede, e um corte por área o descartou. Procurar os materiais minoritários de cada peça.
- **Conferir pintura contra o kit sem luz** (kit_flat.py: basecolor como emissão, só a peça): com luz não dá para separar cor de sombra.

## Metal Worker A (2026-12-22)
- **47 grupos, 1.887 peças, 777.408 triângulos no kit** (malha antiga a 51%: reexportada inteira, com UVs e normais). Todos os grupos a no máximo 3,5 mm. Chaves `mw_`, `MW_XF`, `MW_ST` (13), `MW_OB` (34). Ordem dos scripts: libpar -> labcols -> masonry -> libinject -> sharpen -> cull; os scripts estão copiados em reference/kb3d/mesh/tools.
- **Peça única muito fina (estátua, 45 mil triângulos):** decim.py não termina (cada região carrega os pontos absorvidos). bigdecim.py reduz em fatias paralelas, três passadas com as fatias deslocadas: 24 s, 3,5 mm.
- **Cor de um ponto por célula (masonry.py):** só os triângulos do kit cuja caixa toca a célula; mesmo resultado, de mais de 5 min para 38 s.
- **Tecido com padrão grande (TentPatternB):** pintado por regiões como a alvenaria; numa cor só a tenda turquesa ficava cinza. Tapetes, faixas de potes e peles continuam de uma cor, como nos outros prédios.
- **Ao injetar um prédio novo, os índices das regiões pintadas mudam** (ficam depois da biblioteca): refazer a visibilidade (vis.mjs) dos grupos pintados antigos (fd_Building), não só dos novos.

## Estratégia: a cena é a referência (2026-12-22, decisão do usuário)
- O `workbench.js` chegou a 85 MB (o GitHub recusa 100 MB). Os modelos do kit saíram do repositório para o acervo local `reference/kb3d/acervo/workbench_acervo.js`; o Lab ficou com a cena principal e as peças do complexo. Só entra em `src/` o que o usuário escolher para a cena.
- **Peso medido no acervo** (só os dados; compactado como o build faz): obelisco 1,5 MB; Músico 3,4; Metal Worker 3,8; Fruit Dealer 3,9; doca 5,6; pirâmide em construção 12,1. A página inteira tem cerca de 0,1 MB: um prédio inteiro não entra como está, precisa de versão para a cena (LODs, peças repetidas por instância, coordenadas compactas).
- O complexo da pirâmide é leve porque é todo função (`mesh*` em src/meshes.js), sem tabelas de vértices.
- Medir a cena antes e depois de cada elemento: `scene_measure.mjs`. Base: 1920x1080, 3,8 a 5,9 ms de GPU, até 2,7 M triângulos na vista principal.

## Tool Maker A (2026-12-23)
- **50 grupos (48 medidos e as 2 palmeiras do projeto), 1.538.078 triângulos no kit** (malha antiga a 26%: reexportada inteira). Desvio máximo de 5,3 mm, menos uma dobra do pano do telhado junto à estaca (17,6 mm). Chaves `tm_`, `TM_XF`, `TM_ST` (17), `TM_OB` (33). Modelo no acervo local.
- **Textura de mais de uma cor:** a média apaga o desenho. `EXTRA` em masonry.py pinta por regiões também o reboco com faixa laranja (MudPlasterOrange), a lona de dois tons (FabricTentC), os papiros (AtlasOpacityA) e o pano de hieróglifos.
- **Tábuas de textura (WoodPlank): não pintar por regiões** (vira camuflagem e fica pesado). `planks()` corta os triângulos pelas juntas lidas na textura, cada tábua com seu tom: 4 mil triângulos em vez de 77 mil.
- **Tijolo em parede grande:** `MINB=0.24` (com 6 cm, a torre dava 828 mil triângulos).
- **Reconhecer peças densas (libtype.py):** 200 pontos de amostra primeiro, a peça toda só se a amostra encaixar: de mais de 10 minutos para 1.
- **Medir em paralelo:** ladder/tent não dependem dos grupos ainda não reconhecidos: 42 grupos em 50 s. Panos muito densos: bigdecim.py.

## Drinking Hall A (2026-12-24)
- **58 grupos, 1.025.037 triângulos no kit** (malha antiga a 39%: reexportada inteira). Desvio máximo de 5,2 mm, e as áreas pintadas iguais às do kit. Chaves `dh_`, `DH_XF`, `DH_ST` (16), `DH_OB` (42). Modelo no acervo local.
- **Cortar pelo desenho da própria textura (texcells.py, usado por masonry.py):** contornos lidos no mapa de altura, nas cores e na opacidade, e os triângulos do kit cortados por eles: blocos de cantaria, ladrilhos, cada pedra do calçamento, franjas da palha, traços do letreiro, estampas do toldo e dos potes. Linhas limpas, sem o serrilhado da pintura por regiões.
- **Pedras e blocos passam da borda da textura:** procurar também nas repetições vizinhas; sem isso somem partes. Conferir sempre a área pintada contra a do kit, por peça.
- **Tons de estampas coloridas:** separar também pelo matiz, com sementes de cor afastadas; só por brilho, vermelho e azul se misturam.
- **Peças de 2 anéis com pontas que não se correspondem (postes, soleiras):** até 9 cm de desvio; `RAW=1` em masonry.py usa a malha medida.
- **Reconhecer formas em lote (libtypes.py, libpar2.sh):** a biblioteca é lida uma vez só, com o mesmo resultado: 9 grupos em 22 s em vez de vários minutos.

## Textile Artisan A, repasse (2026-12-24)
- **O primeiro modelo (2026-11) foi trocado pelo medido:** 30 grupos, 1.435.358 triângulos no kit. Chaves `ta_`, `TA_ST` (13), `TA_OB` (17). `meshKitTextile` continua no arquivo: a lamparina do Musician vem dele e não pode mudar.
- **Tecidos densos:** simplificar antes de recortar, cada pedaço da textura separado e com a borda intacta (`slim` em masonry.py): o desenho não sai do lugar.
- **Fios claros entre dois contornos** (sobras da simplificação) vão para o tom vizinho; sem isso o tijolo fica com riscos de reboco.
- **Desenho por prédio:** panos de 2 m pedem desenho mais grosso (texcells.py, `ta_` e `ta2_`), senão um pano passa de 45 mil triângulos.
- **Fila de recortes (paintq.py)** e nenhuma simplificação da malha cujo resultado não é usado: um tapete travado havia 16 minutos passou a 10 segundos.
- **Paus abertos numa ponta no próprio kit:** capends.py põe a tampa, só nas formas usadas por aquele prédio.

## Musician A, repasse (2026-12-24)
- **O primeiro modelo foi trocado pelo medido:** 49 grupos, 1.792.909 triângulos no kit (com o Tarp). Chaves `ms_`, `MS_ST` (11), `MS_OB` (38). O pano pendurado (`Tarp`) e as seis lamparinas continuam os do primeiro modelo, por decisão do usuário: `msKept` os põe no lugar. `meshKitMusician` e `muItem` ficam no arquivo: a pirâmide em construção usa peças deles.
- **Peças que não se refazem:** os rótulos do kit vão em `<grupo>.excl.json` e libinject.py os deixa de fora (senão a lamparina sai em dobro).
- **Listras pintadas** (cornija): faixas exatas medidas no perfil da textura (`stripes` em texcells.py), não manchas por tom.
- **Vime:** a trama é regular; passo de linhas e colunas pela transformada de Fourier e uma vareta por cruzamento (`weave`).
- **Tamanho real da estampa antes de escolher o desenho:** onde ela se repete a cada 39 cm, o desenho cheio custa 97 mil triângulos por almofada e nem se vê; ali vale o mais simples.
- **Retalhos claros nos tambores do kit** não estão na malha (medido: o couro fica 3 mm por dentro do vime em toda volta); devem vir do relevo do material no render: não se copiam.

## The Oracle A (2026-12-24)
- **Medido inteiro:** 27 grupos, 1.129.536 triângulos no kit. Chaves `or_`, `OR_ST` (10), `OR_OB` (17). Desvio máximo 10 mm (cobertura de palha), até 6 mm no resto.
- **Janela que some no render do kit não é janela fechada:** o material tem relevo por deslocamento e o reboco tapa o vão. Conferir com raio na malha (`scene`/`object.ray_cast`) antes de mexer: a malha manda.
- **Barras pintadas entre duas bordas** (`frieze` em texcells.py): cada barra com as suas bordas medidas pelo perfil de cor; mais leve e mais limpo que o desenho por tons.
- **Mudança de cor bem na aresta da parede:** a linha irregular da textura vira serrilhado ali; descer a linha um fio (2% da textura) tira o defeito.
- **Sem chamas:** a cidade perdida tem braseiros apagados (src/meshes.js), então os planos de fogo do kit (`DecalsFire`) ficam de fora por `.excl.json`.
- **Redução de malha muito grande** (tronco de 54 mil, falcão de 101 mil triângulos): leva de 15 a 25 minutos num processo só; começar por ela.
- **libinject.py só depois do ALLDONE:** `items.json` ainda está sendo escrito na etapa de encaixe.

## Palácio real (2026-12-24)
- **Medido inteiro:** 55 grupos, 2.805.039 triângulos no kit. Chaves `rp_`, `RP_ST` (12), `RP_OB` (43).
- **Peça pintada repetida é referência, não cópia** (`paintref.py`): mesma malha e mesmas coordenadas de textura, só movida, também entre prédios. 162 das 335 peças reaproveitaram o desenho pronto (`<grupo>.refs.json`, lido por libinject.py).
- **Textura com vários frisos** (`bands` em texcells.py): cada faixa com os seus próprios tons; numa paleta só, as cores de uma faixa comem as da outra. Triângulos pintados (`zigzag`): seguir as linhas escuras pelo melhor caminho e dar a cada triângulo a sua cor.
- **Blocos com junta visível:** o bloco recolhido meia junta, a junta com a cor dela.
- **Vértices certos não bastam:** friso fino com um lado aberto, copiado por giro, tem os mesmos pontos e a abertura do lado errado. `ownmesh.py` compara também as faces e dá à peça a sua própria malha.
- **Estátua muito densa** (60 a 73 mil triângulos): `bigdecim.py`, em fatias paralelas, leva 1 a 2 minutos; tent.py passa de 50. Usar desde o início.
- **Água do kit é transparente:** desenhada com a pedra do fundo escurecida, na altura da água.

## Acervo separado por prédio (2026-12-25)
- **Um arquivo por prédio:** `reference/kb3d/acervo/<prédio>.json` (formas, posições e paleta, tudo o que ele usa). `workbench_acervo.js` ficou só com o código (12 MB), e `indice.json` lista os grupos. Um arquivo único de 414 MB estava perto do limite do navegador (512 MB).
- **Um prédio na memória por vez:** `kitData` lê o arquivo ao montar um modelo e solta o anterior.
- **Paleta por prédio:** as cores vão para o desenho como `uniform` (viewer.js), não mais fixas no programa. Um prédio novo não precisa mais disputar as 256 cores com os outros.
- **Separar:** `python reference/kb3d/mesh/tools/split.py <workbench inteiro> reference/kb3d/acervo [prédio]`. Com o prédio no fim, só o arquivo dele é escrito.
- **Conferência ao mexer no formato:** soma de verificação de cada modelo, antes e depois (576 iguais).

## Estátua orgânica redesenhada leve (esfinge, 2026-12-26)
- **Medir por raios:** de um eixo ou de um ponto até a superfície, com mais estações onde ela curva. Dá metade da superfície a menos de 1 cm com 11 KB de código e tabelas.
- **Pontas em cúpula, não em tampa:** frente do peito, traseira e dedos em raios que giram até a frente. Tampa reta deixa dobras.
- **Cada membro com a sua medida:** rabo, braço ou barba medidos junto com o corpo viram lâminas ou sulcos. Tirar o membro da medida do corpo e desenhá-lo à parte.
- **Duas peças que se encontram:** uma afunda aos poucos por baixo da outra; corte brusco aparece como faixa escura.
- **Raio que não bate em nada** volta como distância enorme: tratar antes de comparar.
- **Arredondar a 1 cm ondula superfície lisa** onde os raios se juntam: na cabeça e na traseira, 2,5 mm.
- **Olhar por dentro e por baixo:** entre as patas, debaixo da barba, atrás do rabo e da pulseira.
