# DefinitiveAlign

Anchor Point Mover + Align para o Premiere Pro, num painel compacto.
Selecione clipes na timeline e clique: o anchor point vai para o ponto escolhido sem a imagem sair do lugar, ou o clipe se alinha ao quadro da sequência (ou aos outros clipes selecionados), como no After Effects.

by revmpt

## Instalar
1. Baixe o `DefinitiveAlign-vX.zip` em [Releases](https://github.com/DaviGerhardt/DefinitiveAlign/releases/latest) e extraia.
2. Feche o Premiere e dê dois cliques em **Instalar.bat**.
3. No Premiere: **Janela › Extensões › DefinitiveAlign**.

Sem Creative Cloud nem ZXP installer: o instalador só copia a pasta para
`%APPDATA%\Adobe\CEP\extensions\DefinitiveAlign` e libera extensões não assinadas (`PlayerDebugMode`).

## Usar
| Parte | O que faz |
|---|---|
| **Anchor Point** (grade 3×3) | Leva o Anchor Point do **Motion** e, se o clipe tiver, do efeito **Transform** para aquele ponto do clipe (com o crop do Motion). A Position é compensada: a imagem não se mexe. **Alt + clique** move o anchor sem compensar. |
| **Align** (6 botões) | Esquerda, centro horizontal, direita, topo, centro vertical, base. **Sequência**: alinha ao quadro. **Seleção**: alinha os clipes selecionados entre si (2 ou mais). |
| **Keyframes** | Se a Position tem keyframes, todos andam juntos: a animação continua a mesma, só muda de lugar. |
| **Desfazer** (rodapé) | Volta o último clique inteiro de uma vez. (O Ctrl+Z do Premiere também funciona, mas desfaz uma propriedade por vez.) |
| **Menu ≡** | Liga/desliga "Aplicar também no Transform", procurar atualização, GitHub, versão. |

Leva em conta Scale, Scale Width, Rotation e o Crop do Motion. O tamanho do clipe vem da mídia original.

### Limitações
- **Legendas da trilha de Captions** não aparecem para scripts: o Premiere não deixa ler nem mover.
- **Textos e gráficos (Essential Graphics, MOGRT)**: o Premiere não informa o tamanho da caixa de texto, então eles são tratados como um quadro do tamanho da sequência. O rodapé avisa "tamanho aproximado".
- **Skew** do Transform e "Escalar para o tamanho do quadro" não entram na conta.

## Atualizações
O painel confere os Releases deste repositório ao abrir (e a cada 6 h). Se houver versão nova, aparece um aviso no topo; um clique baixa, confere o SHA-256, guarda backup da versão atual e troca os arquivos.

## Como funciona
| Parte | Arquivo |
|---|---|
| Painel (CEP, HTML/JS, Node) | `extension/index.html`, `extension/css/app.css`, `extension/js/app.js` |
| Base: pastas, configurações, HTTP, ponte com o Premiere | `extension/js/core.js` |
| Cálculo do anchor/align e escrita no Motion/Transform (ExtendScript) | `extension/jsx/host.jsx` |
| Atualização automática | `extension/js/updater.js` |

Configurações e registro ficam em `%APPDATA%\DefinitiveAlign`.

## Publicar uma versão
Aumente a versão em `extension/CSXS/manifest.xml` (os dois `Version`) e em `latest.json` (com as novidades) e faça push na `main`.
A Action monta o `.zip` e cria o Release.

## Depurar
Com o painel aberto no Premiere, abra `http://localhost:8096` no navegador para ver o console.
