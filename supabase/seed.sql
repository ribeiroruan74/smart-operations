-- Dados iniciais da empresa demonstrativa NEXO SERVIÇOS (fictícios).
-- Rode após a migração. Para outra empresa, troque slug/nome/categorias/equipe.
insert into public.companies (id, slug, name)
values ('00000000-0000-4000-8000-000000000001', 'nexo', 'NEXO SERVIÇOS')
on conflict (slug) do nothing;

insert into public.categories (company_id, slug, name, keywords) values
 ('00000000-0000-4000-8000-000000000001','eletrica','Elétrica', array['energia','tomada','disjuntor','curto','fiação','fio','luz','lâmpada','quadro elétrico','faísca','choque','elétric','eletric']),
 ('00000000-0000-4000-8000-000000000001','hidraulica','Hidráulica', array['vazamento','cano','torneira','água','agua','esgoto','entupi','descarga','infiltra','registro','bomba','pia','ralo']),
 ('00000000-0000-4000-8000-000000000001','climatizacao','Climatização', array['ar-condicionado','ar condicionado','split','climatiza','refrigera','não gela','evaporadora','condensadora','pmoc']),
 ('00000000-0000-4000-8000-000000000001','limpeza','Limpeza', array['limpeza','higieniza','faxina','carpete','vidro','pós-obra','lixo','dedetiza']),
 ('00000000-0000-4000-8000-000000000001','instalacao','Instalações', array['instala','montagem','montar','fixar','suporte','divisória','persiana','câmera']),
 ('00000000-0000-4000-8000-000000000001','ti_redes','TI e Redes', array['internet','rede','wi-fi','wifi','roteador','computador','impressora','servidor','sistema','switch']),
 ('00000000-0000-4000-8000-000000000001','manutencao_predial','Manutenção predial', array['porta','fechadura','pintura','parede','piso','telhado','goteira','forro','janela','portão'])
on conflict (company_id, slug) do nothing;

insert into public.professionals (company_id, name, role, specialties, availability, phone, max_concurrent) values
 ('00000000-0000-4000-8000-000000000001','Carlos Menezes','Eletricista', array['eletrica','manutencao_predial'],'disponivel','5581900100001',4),
 ('00000000-0000-4000-8000-000000000001','Juliana Rocha','Encanadora', array['hidraulica','manutencao_predial'],'em_campo','5581900100002',4),
 ('00000000-0000-4000-8000-000000000001','Rafael Tavares','Técnico de refrigeração', array['climatizacao'],'disponivel','5581900100003',4),
 ('00000000-0000-4000-8000-000000000001','Marina Lopes','Líder de limpeza', array['limpeza'],'disponivel','5581900100004',5),
 ('00000000-0000-4000-8000-000000000001','Thiago Andrade','Técnico de TI', array['ti_redes'],'disponivel','5581900100005',4),
 ('00000000-0000-4000-8000-000000000001','Patrícia Nunes','Instaladora', array['instalacao','eletrica'],'em_campo','5581900100006',4),
 ('00000000-0000-4000-8000-000000000001','Bruno Siqueira','Técnico multifunção', array['climatizacao','instalacao'],'disponivel','5581900100007',4),
 ('00000000-0000-4000-8000-000000000001','Ana Beatriz Costa','Auxiliar de manutenção', array['limpeza','manutencao_predial'],'ausente','5581900100008',4);

-- Depois de criar o usuário gestor em Authentication > Users, vincule-o:
-- insert into public.profiles (user_id, company_id, full_name, role)
-- values ('<UUID-DO-USUARIO>', '00000000-0000-4000-8000-000000000001', 'Nome do Gestor', 'admin');
