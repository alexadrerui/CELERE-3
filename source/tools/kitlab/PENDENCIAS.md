# Pendências do complexo da pirâmide

Achados da checagem por cortes e do crítico, de 2026-11-26. A checagem comparou a entrada do jogo
(`meshKitEntrance`, em `src/meshes.js`) com a BuildingA do kit, em 38 cortes mais 13 extras.
Ficou para depois; nada disto foi alterado ainda. Para refazer a checagem, use
`node tools/kitlab/section_check.mjs entrance <pasta>` com o servidor do Kit Lab rodando e as malhas do kit
exportadas (LICOES, regra 15).

## Entrada (portão)

### Principais (aparecem no jogo)
1. **Telhado do salão.** O kit sai da fachada numa curva levemente abaulada e só vira reta por volta de
   z ≈ 20. O nosso desce em reta desde z ≈ 1 e fica 0,5 a 0,9 m mais baixo entre z 3 e 18.
   - Medidas: x=0, z≈8: kit 46,6 contra nosso 45,8; z=13: 45,6 contra 44,8.
   - O que fazer: curvar a cumeeira até z ≈ 20.
2. **Paredes entre a torre e o arco**, cerca de 2 m à frente. No kit:
   - a face fica em z ≈ -3,9, com um recuo no alto em z ≈ -3,4 (y de 24,7 a 27,3);
   - um pilar estreito encosta na torre (x de ±12,7 a ±14,6) e avança até z ≈ -4,7.
   - O nosso: um bloco único com a face em z -5,6 a -6,0.

### Menores
3. **Blocos laterais.**
   - O topo e o arremate contra o salão estão cerca de 0,6 m mais baixos: z=13 dá 25,3 contra 24,8;
     z=25 dá 21,4 contra 20,7; o arremate dá 28,3 contra 27,6.
   - A parede de fora está em ±19,6, contra ±19,2 no kit.
4. **Nicho da face de fora da torre.**
   - Abertura: o kit tem 1,6 m (z de -4,1 a -2,5); o nosso tem 2,6 m.
   - Ombreiras: no kit têm 0,9 m, ficam dentro da abertura e saem cerca de 0,5 m. As nossas têm 1,2 m e saem cerca de 1 m.
   - Verga: a nossa é pesada (y de 17,5 a 19, saindo 1,2 m); o kit tem só um arremate pequeno em y ≈ 16.
5. **Pé da torre** 0,5 m mais largo de cada lado: ±34,7 contra ±34,2. No topo a largura bate.

### Detalhes
6. **Fachada do arco** 0,6 m à frente: z -7,2 contra cerca de -6,7 no kit.
7. **Lado de dentro, atrás da fachada:** falta uma viga (y de 31,4 a 35,4, x=±6, z de -6,8 a -5,0) e uma saliência em y ≈ 39,5.
   Só aparece de dentro do salão.

### Fica como está (decidido)
- As costas da torre vão cerca de 2,7 m além das do kit.
- O capitel dos pilares do muro interno é em degraus.
- O braseiro no topo das torres fica: no kit é uma peça separada.

## Muro
- No Kit 3D, o muro do kit parece bem menor que o nosso. Conferir a escala e a altura com a checagem por cortes
  (`section_check.mjs wall`).

# Revisão completa de 2026-12-22 (superfície medida nos dois sentidos, cena real x kit)

**Andamento (2026-12-22):**
- Muro, aba da pirâmide, folhas dos obeliscos, estandarte e terraço: aprovados, já em `src/`. Terraço desligado por decisão do
  usuário (22/12): `KP.terraceOn: false`; tudo o que é dele, com as bandeiras e as tochas ao lado, depende dessa chave (desligado, o muro fecha reto).
- `kitTools` (`src/meshes.js`): ferramentas comuns do terraço e da entrada (faces, sólidos, cornija varrida).
- Entrada refeita: aprovada, já em `src/` (urnas, calçada e poste em `city.js`; `clipPyramid` apagado).
- Pirâmide refeita: aprovada, já em `src/` (`meshPyramidCased`, `PYR_BASE`, `PYR_RUN`, `PYR_HALF`; a entrada acompanha a face por
  `PYR_HALF`). Granito preto mantido.
- Obeliscos medidos e refeitos: aprovados, já em `src/`: os de canto (`meshKitObelisk(lod)`: 20% do kit a mais de 25 cm antes, 0%
  agora) e o do fim da calçada (`meshKitPost`, com o piso redondo; `meshKitCauseway` e `meshKitBeam` ajustados).
- Falta medir o tempo de GPU dos obeliscos novos (a placa estava ocupada em 22/12): `scene_measure.mjs`.
- Faces enterradas (22/12): toda face da entrada é cortada a 2 cm da face da pirâmide (`clip`, em `meshKitEntrance`). O muro para
  em cada torre (`spans`), e torres, pilares e postes são recortados onde entram nele (`carve`, em `meshEnclosure`). O recorte cria
  alguns triângulos: o total ficou igual ao de antes, sem faces à vista por dentro. O terraço, se voltar, merece o mesmo.
- Prévia na cena real: `python reference/kb3d/revisao_piramide/previa.py` (sem o terraço, como a cena) e `previa.py com` (com ele).

Provas e números: `reference/kb3d/revisao_piramide/` (local). "Fora" = parte da superfície
visível do kit sem a nossa a menos de 25 cm.

| peça | fora | média |
|---|---|---|
| Pirâmide | 77% | 0,59 m (máx. 1,20) |
| Muro | 60% | 0,51 m |
| Entrada | 58% | 1,8 m |
| Terraço | 35% | 0,46 m (máx. 7,35) |
| Potes | 35% | 0,21 m |
| Braseiro | 28% (só a chama) | 0,53 m |
| Estandarte | 23% | 0,15 m |
| Obelisco | 20% | 0,18 m |
| Tocha | 4% | 0,08 m |

## 1. Terraço
- Frente do andar de cima: o kit tem moldura inclinada em cada painel, porta central e degrau; o nosso é uma rampa lisa.
  As duas tochas altas (x -153,8) saem de dentro da rampa: o pé dela está ~1,5 m à frente do kit.
- Laterais do andar de cima: o kit tem portas altas com moldura e banco corrido; o nosso tem janelinhas douradas.
- Cornijas: côncavas e listradas finas no kit; faixa reta com blocos coloridos no nosso.
- Pavilhões da frente: no kit são fechados dos lados, com portal aberto e rodapé; os nossos são 4 pilares com teto.
- Paredes: faltam as molduras de tubo e as colunas listradas de canto. Escada: corrimão de pedra com tubo dourado no
  kit; faixa vermelha no nosso.
- Peças do interior ausentes (portas abertas no kit): 8 tochas e 6 potes de 3,3 m.

## 2. Muro
- Está ~1,1 m para dentro (face externa em 122,5; kit 123,7).
- Perfil: no kit a faixa de cima avança ~0,8 m sobre os painéis; no nosso é rente. Altura 11,5 contra 10,7.
- Rodapé: 1,4 m de altura e só do lado de fora no kit; o nosso existe dos dois lados e é bem mais largo.
- Ameias: passo de 6,65 m, vãos retos com fundo inclinado; as nossas têm 7,2 m e são trapézios.
- Pilastras do pátio fora de fase com as do kit.

## 3. Entrada
- Os 7 itens de cima continuam valendo. Fachada do arco ~1,5 a 2 m à frente; torres ~1,5 m mais fundas para cada lado.
- Colunas do arco: redondas e grossas no kit, quadradas no nosso. Faltam as faixas listradas ao lado do arco.
- Nicho da torre: laje rasa no kit, moldura funda no nosso.
- Porta: o kit tem duas urnas com fogo (TorchBowl, 2,8 m); o nosso tem tochas altas.

## 4. Pirâmide
- Pé ~1,2 m para dentro (105,2 contra 106,4 na meia largura) e a inclinação cruza a do kit no meio.

## 5. Defeitos de face
- **Pisca (faces no mesmo plano):** crista do muro, reboco contra pedra, na volta toda (y 10,2 a 10,9); telhado dos blocos
  laterais da entrada (y 27); ponta do telhado do salão (z 49 a 52); bordas da flâmula.
- **Aberto por baixo:** aba da ponta dourada da pirâmide (y 81,5); friso do muro do pátio (y 8,8); pé das folhas douradas
  dos obeliscos; pé do mastro do estandarte.

## Ficam como estão (decisões)
- Granito preto polido na pirâmide.

## Esfinge das pirâmides (decidido em 2026-12-25)

- **Trocar a grande esfinge perto das pirâmides pela esfinge alada do Palácio real** (grupo `Sphinx`, chave `rp_Sphinx` do acervo). Ainda não feito.
- Hoje ela é o `meshSphinx` ampliado: `src/city.js` ("the great sphinx"), posição `SPHINX` em `src/layout.js`, cerca de 75 m de comprimento.
- A do palácio tem cerca de 22 m de comprimento: precisa de uns 3,4x para ocupar o mesmo lugar. São 88 mil triângulos.
- Só a grande muda. As esfinges das avenidas e da praça usam o mesmo `meshSphinx` e ficam como estão.
- Mostrar a prévia antes de aplicar; conferir a base, a cova na rocha e a colisão.
