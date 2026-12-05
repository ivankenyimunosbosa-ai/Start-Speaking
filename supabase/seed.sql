-- Start Speaking — initial catalogue (demo content, editable).
insert into public.specialties (slug, name) values
  ('electrical', 'Electrical Engineering'),
  ('civil', 'Civil Engineering'),
  ('industrial_organization', 'Industrial Organization'),
  ('process', 'Process Engineering'),
  ('technical_sales', 'Technical Sales');

insert into public.scenarios (specialty_id, kind, title, agent_role, context) values
  ((select id from public.specialties where slug = 'process'), 'supplier_meeting',
   'RO membrane supplier meeting', 'sales engineer from a reverse osmosis membrane manufacturer',
   'The user is preparing a seawater desalination project and must discuss operating pressure, recovery rate, permeate quality and delivery times for the membranes.'),
  ((select id from public.specialties where slug = 'process'), 'technical_discussion',
   'High-pressure pump failure', 'plant operations manager',
   'A high-pressure pump in the RO train is vibrating and the flow has dropped. The user must explain possible causes and agree next steps.'),
  ((select id from public.specialties where slug = 'electrical'), 'client_meeting',
   'Switchboard delivery delay', 'client project manager',
   'The electrical switchboards for the client''s plant will arrive two weeks late. The user must explain the reason and propose a recovery plan.'),
  ((select id from public.specialties where slug = 'civil'), 'coordination',
   'Site progress meeting', 'main contractor site manager',
   'Weekly progress meeting on site. The concrete pour for the foundations is behind schedule because of rain. The user coordinates the new plan.'),
  ((select id from public.specialties where slug = 'industrial_organization'), 'presentation',
   'Project status presentation', 'steering committee member who asks follow-up questions',
   'The user presents the project status: schedule, budget, risks and next milestones, to a steering committee.'),
  ((select id from public.specialties where slug = 'technical_sales'), 'negotiation',
   'Tender price negotiation', 'procurement manager of an international client',
   'The client says the technical-economic offer is 8 % above budget. The user defends the value of the offer and negotiates scope, payment terms or price.'),
  (null, 'job_interview',
   'Engineering job interview', 'hiring manager at an international engineering company',
   'Interview for an engineering position. Ask about experience, a difficult project and teamwork, adapted to the user''s specialty.'),
  (null, 'small_talk',
   'Coffee break with a colleague', 'friendly foreign colleague at a conference',
   'Informal chat during a coffee break at an engineering conference: travel, hobbies, work and the event.');
