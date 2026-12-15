# Perfil ICC sRGB (OutputIntent)

`sRGB-IEC61966-2.1-lcms.icc` é um perfil sRGB (classe `mntr`, espaço `RGB`, PCS `XYZ`, versão ICC 4.4)
gerado localmente com LittleCMS 2.16 (`PIL.ImageCms.createProfile("sRGB")` / Pillow 10.4.0),
a partir das primárias padrão sRGB (IEC 61966-2.1). Não é copiado de um perfil proprietário de terceiros.

- Licença do gerador LittleCMS: MIT (texto em `LICENSE-LittleCMS.txt`).
- Uso: `OutputIntent` `/S /GTS_PDFA1` no catálogo do PDF.

Nota sobre o host: o único perfil ICC preexistente encontrado
(`pdfjs-dist/iccs/CGATS001Compat-v2-micro.icc`, licença CC0) tem espaço de cor CMYK (`scnr`),
portanto não serve como OutputIntent sRGB e não foi incorporado.
