# DefinitiveAlign

Anchor Point Mover + Align para o Premiere Pro, num painel compacto.
Selecione clipes na timeline e clique: o anchor point vai para o ponto escolhido sem a imagem sair do lugar, ou o clipe se alinha ao quadro da sequência (ou aos outros clipes selecionados), como no After Effects.

by revmpt

## Instalar
1. Baixe o `DefinitiveAlign-Setup-vX.exe` em [Releases](https://github.com/DaviGerhardt/DefinitiveAlign/releases/latest) e dê dois cliques.
   Se o Windows mostrar "O Windows protegeu o computador", clique em **Mais informações › Executar assim mesmo**.
2. No Premiere: **Janela › Extensões › DefinitiveAlign**. Se ele não aparecer, feche e abra o Premiere.

Sem Creative Cloud nem ZXP installer: o instalador copia o plugin para
`%APPDATA%\Adobe\CEP\extensions\DefinitiveAlign` e libera extensões não assinadas (`PlayerDebugMode`).
O mesmo arquivo atualiza (rode por cima) e desinstala. Também dá para desinstalar nos **Aplicativos** do Windows.

## Usar
| Parte | O que faz |
|---|---|
| **Anchor Point** (grade 3×3) | Leva o Anchor Point do **Motion** e de **todos os efeitos Transform** do clipe (presets com vários Transforms empilhados também) para aquele ponto do clipe (com o crop do Motion). A Position é compensada: a imagem não se mexe. **Alt + clique** move o anchor sem compensar. |
| **Align** (6 botões) | Esquerda, centro horizontal, direita, topo, centro vertical, base. **Sequência**: alinha ao quadro. **Seleção**: alinha os clipes selecionados entre si (2 ou mais). **Shift + clique** num dos centros centraliza nos dois eixos. |
| **Keyframes** | **Com zoom, pop ou giro** (Scale ou Rotation animados): a animação passa a sair do anchor escolhido e a Position fica parada (uma animação de Position feita à mão é substituída). A imagem fica no lugar no keyframe com o Scale mais perto de 100%: o começo de um zoom-in, o fim de um pop-in. **Sem Scale animado** (um slide, por exemplo): todos os keyframes andam juntos e a animação é mantida. No Align, os keyframes de Position sempre andam juntos. |
| **Desfazer** (rodapé) | Volta o último clique inteiro de uma vez. (O Ctrl+Z do Premiere também funciona, mas desfaz uma propriedade por vez.) |
| **Menu ≡** | Liga/desliga "Aplicar também no Transform", Diagnóstico, procurar atualizações, GitHub, versão. |
| **Diagnóstico** | Com um clipe selecionado, grava tudo o que o script lê dele em `%APPDATA%\DefinitiveAlign\diagnostico.txt`, copia e abre no Bloco de Notas. Mande esse texto quando algo não ficar certo. |

Leva em conta Scale, Scale Width, Rotation e o Crop do Motion. O tamanho do clipe vem da mídia original.

### Limitações
- **Legendas da trilha de Captions** não aparecem para scripts: o Premiere não deixa ler nem mover.
- **Textos e gráficos (Essential Graphics, MOGRT)**: o Premiere não informa o tamanho da caixa de texto, então eles são tratados como um quadro do tamanho da sequência. O rodapé avisa "tamanho aproximado".
- **Skew** do Transform e "Escalar para o tamanho do quadro" não entram na conta.
- **Transform abaixo de Drop Shadow, Turbulent Displace e afins**: esses efeitos desenham fora da imagem e o Premiere desenha o Transform numa tela maior, então a imagem pula. Deixe o **Transform em 1º na lista de efeitos** (o rodapé avisa). Efeitos de cor (Lumetri etc.) acima dele não atrapalham.
- Efeitos que mexem na imagem e o plugin não sabe calcular (Basic 3D, Offset, Corner Pin, Crop, Mirror, zoom/shake de terceiros...): o rodapé avisa em amarelo.

## Atualizações
O painel confere os Releases deste repositório ao abrir (e a cada 6 h). Se houver versão nova, aparece um aviso no topo; **Atualizar agora** baixa o instalador, confere o SHA-256 e instala em silêncio, mesmo com o Premiere aberto.

## Como funciona
| Parte | Arquivo |
|---|---|
| Painel (CEP, HTML/JS, Node) | `extension/index.html`, `extension/css/app.css`, `extension/js/app.js` |
| Base: pastas, configurações, HTTP, ponte com o Premiere | `extension/js/core.js` |
| Cálculo do anchor/align e escrita no Motion/Transform (ExtendScript) | `extension/jsx/host.jsx` |
| Atualização automática | `extension/js/updater.js` |
| Instalador (Inno Setup) | `release/setup/DefinitiveAlign.iss`, montado por `release/build.js` |
| Desenhos do instalador | `release/arte.js` |

Configurações e registro ficam em `%APPDATA%\DefinitiveAlign`.

## Publicar uma versão
Aumente a versão em `extension/CSXS/manifest.xml` (os dois `Version`) e em `latest.json` (com as novidades) e faça push na `main`.
A Action testa o instalador num Windows (instalar, atualizar, desinstalar) e cria o Release. Em ramos `claude/**` ela só testa, com fotos das telas.

## Depurar
Com o painel aberto no Premiere, abra `http://localhost:8096` no navegador para ver o console.
