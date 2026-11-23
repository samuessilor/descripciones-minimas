ALTER TABLE "catalogo_item" DROP CONSTRAINT "catalogo_item_catalogo_valido";--> statement-breakpoint
ALTER TABLE "catalogo_item" ADD CONSTRAINT "catalogo_item_catalogo_valido" CHECK ("catalogo_item"."catalogo" in ('unidad_medida','aspecto_fisico','sugerencia_empaque','area'));--> statement-breakpoint
-- Una cuenta puede tener cualquier area del catalogo (antes: solo las 4 de origen). La base cuida la forma; el servidor, que exista.
ALTER TABLE "usuario" DROP CONSTRAINT "usuario_area_valida";--> statement-breakpoint
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_area_valida" CHECK ("usuario"."area" is null or (btrim("usuario"."area") <> '' and char_length("usuario"."area") <= 60));
--> statement-breakpoint
-- ===== A MANO (2026-11-23): las areas dejan de ser una lista fija en codigo y pasan a ser un catalogo editable =====
-- Se siembran las 4 de siempre, mas cualquier area que ya tenga una cuenta. El administrador crea las nuevas desde «Crear cuenta».
INSERT INTO "catalogo_item" ("catalogo", "valor", "orden", "activo")
SELECT 'area', v.valor, v.orden, true
FROM (VALUES ('Consumibles', 0), ('Mantenimiento', 1), ('Instrumentos', 2), ('Marketing', 3)) AS v(valor, orden)
ON CONFLICT ("catalogo", "valor") DO NOTHING;
--> statement-breakpoint
INSERT INTO "catalogo_item" ("catalogo", "valor", "orden", "activo")
SELECT 'area', d.area, 3 + row_number() OVER (ORDER BY d.area), true
FROM (SELECT DISTINCT "area" FROM "usuario" WHERE "area" IS NOT NULL AND "area" <> '') AS d
ON CONFLICT ("catalogo", "valor") DO NOTHING;
