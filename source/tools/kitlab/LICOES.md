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
