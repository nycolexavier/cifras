# Cifras

Site de consulta de cifras: cada música tem seu próprio link, com mudança de tom
e desenho de como tocar cada acorde no violão, guitarra, baixo e teclado.

## Como publicar as músicas

1. Abra `converter.html` no site (link **Administração** no rodapé).
2. Escolha o PDF do livro de cifras. Ele é lido no navegador e gera o arquivo `musicas.json`.
3. Envie `musicas.json` para a pasta `dados/` deste repositório.

O site lê `dados/musicas.json` automaticamente.

## Edições

Qualquer pessoa pode editar uma cifra no site. A edição fica salva no aparelho dela.
Para publicar edições para todos, use **Baixar arquivo atual + edições** na página de
administração e envie o arquivo para `dados/` de novo.

## Formato da cifra

Texto simples, com os acordes na linha de cima da letra, alinhados com a sílaba:

```
     G        D/F#     Em7
Linha da letra aqui
```

## Publicar o site

Em **Settings → Pages**, escolha *Deploy from a branch*, branch `main`, pasta `/ (root)`.
