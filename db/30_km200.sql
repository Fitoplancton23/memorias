-- 30_km200.sql — el punto del «km 200 viejo»
--
-- La coordenada la pasó Facundo. La anterior (-27.119577, -54.904684) quedaba
-- casi dos kilómetros al norte. El punto propio de la memoria de la familia
-- Buearc no se toca. Se puede correr más de una vez.

update lugares
   set lat = -27.135339049022928,
       lng = -54.90915242674958
 where slug = 'km-200-viejo';

select nombre, lat, lng from lugares where slug = 'km-200-viejo';
