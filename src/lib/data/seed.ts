/**
 * Dados fictícios da NEXO SERVIÇOS para o modo demonstração.
 * Todos os nomes, telefones e e-mails são inventados (telefones 55 81 90000-xxxx).
 */
import { DEFAULT_CATEGORIES, SLA_HOURS, type OrderStatus, type Priority } from "@/config/domain";
import type {
  Category, Client, Company, HistoryEvent, Notification, Professional, ServiceOrder, ServiceRequest,
} from "@/lib/types";
import { classifyByRules } from "@/lib/ai/rules";

export interface DB {
  companies: Company[];
  categories: Category[];
  professionals: Professional[];
  clients: Client[];
  requests: ServiceRequest[];
  orders: ServiceOrder[];
  history: HistoryEvent[];
  notifications: Notification[];
  executions: import("@/lib/types").WorkflowExecution[];
}

// PRNG determinístico para dados estáveis
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

let counter = 0;
const sid = (p: string) => `${p}-${(++counter).toString().padStart(4, "0")}-demo`;

export function buildSeed(now = new Date()): DB {
  counter = 0;
  const rand = rng(42);
  const companyId = "00000000-0000-4000-8000-000000000001";
  const iso = (d: Date) => d.toISOString();
  const minus = (h: number) => new Date(now.getTime() - h * 3600_000);

  const company: Company = { id: companyId, slug: "nexo", name: "NEXO SERVIÇOS", created_at: iso(minus(24 * 60)) };

  const categories: Category[] = DEFAULT_CATEGORIES.map((c) => ({
    id: sid("cat"), company_id: companyId, slug: c.slug, name: c.name, keywords: c.keywords, sla_hours: c.sla_hours ?? null,
  }));

  const pro = (name: string, role: string, specialties: string[], availability: Professional["availability"], max = 4): Professional => ({
    id: sid("pro"), company_id: companyId, name, role, specialties, availability, status: "ativo",
    phone: `5581900${String(100000 + Math.floor(rand() * 899999)).slice(0, 6)}`, max_concurrent: max, created_at: iso(minus(24 * 50)),
  });
  const professionals: Professional[] = [
    pro("Carlos Menezes", "Eletricista", ["eletrica", "manutencao_predial"], "disponivel"),
    pro("Juliana Rocha", "Encanadora", ["hidraulica", "manutencao_predial"], "em_campo"),
    pro("Rafael Tavares", "Técnico de refrigeração", ["climatizacao"], "disponivel"),
    pro("Marina Lopes", "Líder de limpeza", ["limpeza"], "disponivel", 5),
    pro("Thiago Andrade", "Técnico de TI", ["ti_redes"], "disponivel"),
    pro("Patrícia Nunes", "Instaladora", ["instalacao", "eletrica"], "em_campo"),
    pro("Bruno Siqueira", "Técnico multifunção", ["climatizacao", "instalacao"], "disponivel"),
    pro("Ana Beatriz Costa", "Auxiliar de manutenção", ["limpeza", "manutencao_predial"], "ausente"),
  ];

  const cli = (name: string, company_name: string, emailUser: string): Client => ({
    id: sid("cli"), company_id: companyId, name, company_name, email: `${emailUser}@exemplo.com`,
    phone: `5581900${String(200000 + Math.floor(rand() * 799999)).slice(0, 6)}`,
    created_at: iso(minus(24 * 30)), updated_at: iso(minus(24 * 30)),
  });
  const clients: Client[] = [
    cli("Fernanda Albuquerque", "Clínica Vida Plena", "fernanda.vidaplena"),
    cli("Roberto Prado", "Alves & Prado Advogados", "roberto.prado"),
    cli("Sandra Melo", "Padaria Pão Dourado", "sandra.paodourado"),
    cli("Marcos Vieira", "Colégio Horizonte", "marcos.horizonte"),
    cli("Luana Freitas", "Academia Movimento", "luana.movimento"),
    cli("Eduardo Lins", "Hotel Maré Alta", "eduardo.marealta"),
    cli("Camila Barros", "Hub Coworking", "camila.hub"),
    cli("Gustavo Pires", "Restaurante Sabor do Porto", "gustavo.sabordoporto"),
    cli("Renata Cavalcanti", "Condomínio Jardim das Águas", "renata.jardim"),
    cli("Paulo Henrique", "Loja Bella Moda", "paulo.bellamoda"),
  ];

  const templates: { service_type: string; description: string; urgency: Priority }[] = [
    { service_type: "Manutenção corretiva", description: "Disjuntor do quadro elétrico da recepção desarma várias vezes ao dia. Já ocorreu cheiro de queimado perto da tomada da copa.", urgency: "alta" },
    { service_type: "Manutenção corretiva", description: "Vazamento embaixo da pia da cozinha industrial, água acumulando no piso. Registro fechado parcialmente.", urgency: "alta" },
    { service_type: "Manutenção corretiva", description: "Ar-condicionado split da sala de reunião não gela, apenas ventila. Equipamento de 18.000 BTUs, marca Springer.", urgency: "media" },
    { service_type: "Limpeza", description: "Limpeza pós-obra do segundo andar após reforma das salas, aproximadamente 120 m², incluindo vidros.", urgency: "baixa" },
    { service_type: "Suporte técnico", description: "Internet caiu em todo o escritório, roteador com luz vermelha. Equipe de atendimento parada.", urgency: "alta" },
    { service_type: "Instalação", description: "Instalação de 6 câmeras de segurança e suporte de TV na recepção. Preferência pela manhã.", urgency: "baixa" },
    { service_type: "Manutenção corretiva", description: "Porta de vidro da entrada com fechadura travando, clientes com dificuldade de entrar.", urgency: "media" },
    { service_type: "Manutenção preventiva", description: "Manutenção preventiva PMOC de 8 aparelhos de ar-condicionado do hotel, limpeza de filtros e evaporadoras.", urgency: "baixa" },
    { service_type: "Manutenção corretiva", description: "Goteira no teto do salão principal quando chove, mancha no forro de gesso aumentando.", urgency: "media" },
    { service_type: "Suporte técnico", description: "Impressora da secretaria não conecta na rede wi-fi depois da troca do roteador.", urgency: "baixa" },
    { service_type: "Limpeza", description: "Higienização de carpetes e estofados da sala de espera, cerca de 40 m².", urgency: "baixa" },
    { service_type: "Manutenção corretiva", description: "Lâmpadas do estacionamento apagadas e uma tomada soltando faísca na área externa.", urgency: "media" },
    { service_type: "Instalação", description: "Montagem de divisórias de drywall para criar duas salas novas no coworking.", urgency: "media" },
    { service_type: "Manutenção corretiva", description: "Esgoto retornando pelo ralo do banheiro feminino, cheiro forte.", urgency: "alta" },
    { service_type: "Manutenção corretiva", description: "Câmara fria com ar-condicionado parado, risco de perda de mercadoria.", urgency: "critica" },
    { service_type: "Suporte técnico", description: "Servidor de arquivos lento e computadores do financeiro sem acesso à pasta compartilhada.", urgency: "media" },
  ];

  const plan: { status: OrderStatus; ageH: number }[] = [
    { status: "concluida", ageH: 24 * 20 }, { status: "concluida", ageH: 24 * 18 }, { status: "concluida", ageH: 24 * 16 },
    { status: "concluida", ageH: 24 * 14 }, { status: "concluida", ageH: 24 * 12 }, { status: "cancelada", ageH: 24 * 11 },
    { status: "concluida", ageH: 24 * 10 }, { status: "concluida", ageH: 24 * 8 }, { status: "concluida", ageH: 24 * 7 },
    { status: "concluida", ageH: 24 * 6 }, { status: "concluida", ageH: 24 * 5 }, { status: "concluida", ageH: 24 * 4 },
    { status: "concluida", ageH: 24 * 3 }, { status: "agendada", ageH: 50 }, { status: "agendada", ageH: 30 },
    { status: "aguardando_material", ageH: 44 }, { status: "em_execucao", ageH: 26 }, { status: "em_execucao", ageH: 9 },
    { status: "agendada", ageH: 20 }, { status: "em_execucao", ageH: 5 }, { status: "concluida", ageH: 36 },
    { status: "cancelada", ageH: 60 },
  ];

  const requests: ServiceRequest[] = [];
  const orders: ServiceOrder[] = [];
  const history: HistoryEvent[] = [];
  const notifications: Notification[] = [];
  const openCount: Record<string, number> = {};

  const addH = (order: ServiceOrder, at: Date, type: HistoryEvent["type"], description: string, actor = "Sistema", metadata: Record<string, unknown> = {}) =>
    history.push({ id: sid("his"), company_id: companyId, order_id: order.id, protocol: order.protocol, type, description, actor, metadata: { ...metadata, origem: "dados_demo" }, created_at: iso(at) });
  const addN = (order: ServiceOrder, at: Date, recipient_type: Notification["recipient_type"], recipient_name: string, template: string, message: string) =>
    notifications.push({
      id: sid("not"), company_id: companyId, order_id: order.id, recipient_type, recipient_name, recipient_contact_masked: recipient_type === "gestor" ? null : "5581****xxx",
      channel: recipient_type === "gestor" ? "painel" : "whatsapp", mode: recipient_type === "gestor" ? "interno" : "simulado",
      template, message, status: recipient_type === "gestor" ? "registrada" : "simulada", provider_message_id: null, error: null, read: true, created_at: iso(at),
    });

  plan.forEach((p, i) => {
    const t = templates[i % templates.length];
    const client = clients[i % clients.length];
    const created = minus(p.ageH + rand() * 3);
    const protocol = `NEX-${iso(created).slice(0, 10).replace(/-/g, "")}-${(10000 + i * 7919).toString(36).toUpperCase().slice(-5).padStart(5, "X")}`;
    const req: ServiceRequest = {
      id: sid("req"), company_id: companyId, client_id: client.id, protocol, service_type: t.service_type,
      description: t.description, address: `Av. Boa Viagem, ${1000 + i * 37} — Recife/PE`, urgency: t.urgency,
      attachments: [], source: "demo", created_at: iso(created),
    };
    requests.push(req);

    const cls = classifyByRules(
      { description: t.description, service_type: t.service_type, urgency: t.urgency, address: req.address, phone: client.phone, email: client.email, attachments_count: 0 },
      categories, professionals, openCount,
    );
    cls.analyzed_at = iso(new Date(created.getTime() + 60_000));
    const assigned = cls.suggested_professional_id ?? professionals.find((x) => x.specialties.includes(cls.category))?.id ?? professionals[0].id;
    const due = new Date(created.getTime() + SLA_HOURS[cls.urgency] * 3600_000);

    const order: ServiceOrder = {
      id: sid("ord"), company_id: companyId, request_id: req.id, client_id: client.id, protocol,
      title: cls.summary.split(":")[0] + " — " + (client.company_name ?? client.name), description: t.description,
      category: cls.category, priority: cls.urgency, status: p.status, assigned_professional_id: assigned,
      suggested_professional_id: cls.suggested_professional_id, classification: cls, requires_review: false,
      due_at: iso(due), scheduled_for: null, started_at: null, completed_at: null, cancelled_at: null,
      duration_minutes: null, execution_minutes: null, version: 1, created_at: iso(created), updated_at: iso(created),
    };
    const proName = professionals.find((x) => x.id === assigned)?.name ?? "—";

    addH(order, created, "solicitacao", `Solicitação recebida pelo formulário (${client.company_name}).`, "Formulário público");
    addN(order, created, "cliente", client.name, "solicitacao_recebida", `Olá ${client.name.split(" ")[0]}! Recebemos sua solicitação ${protocol}. Nossa equipe já está analisando.`);
    addH(order, new Date(created.getTime() + 60_000), "classificacao", `Classificada como ${cls.category} / prioridade ${cls.urgency} (motor: regras).`);
    const approvedAt = new Date(created.getTime() + (0.5 + rand() * 2) * 3600_000);
    addH(order, approvedAt, "aprovacao", `Triagem aprovada e ordem atribuída a ${proName}.`, "Gestor Demo");
    addN(order, approvedAt, "equipe", proName, "ordem_atribuida", `Nova ordem ${protocol} atribuída a você.`);

    if (p.status !== "cancelada") {
      const sched = new Date(approvedAt.getTime() + (2 + rand() * 20) * 3600_000);
      order.scheduled_for = iso(sched);
      addH(order, approvedAt, "status", `Status alterado: Aguardando aprovação → Agendada.`, "Gestor Demo");
      addN(order, approvedAt, "cliente", client.name, "servico_agendado", `Seu atendimento ${protocol} foi agendado.`);
      if (["em_execucao", "concluida", "aguardando_material"].includes(p.status)) {
        const start = sched < now ? sched : new Date(now.getTime() - 3600_000);
        order.started_at = iso(start);
        addH(order, start, "status", `Status alterado: Agendada → Em execução.`, proName);
        addN(order, start, "cliente", client.name, "servico_iniciado", `O técnico ${proName} iniciou o atendimento ${protocol}.`);
        if (p.status === "aguardando_material") {
          addH(order, new Date(start.getTime() + 3600_000), "status", `Status alterado: Em execução → Aguardando material.`, proName);
        }
        if (p.status === "concluida") {
          const end = new Date(start.getTime() + (1 + rand() * 5) * 3600_000);
          order.completed_at = iso(end);
          order.duration_minutes = Math.round((end.getTime() - created.getTime()) / 60000);
          order.execution_minutes = Math.round((end.getTime() - start.getTime()) / 60000);
          addH(order, end, "status", `Status alterado: Em execução → Concluída.`, proName);
          addH(order, end, "conclusao", `Ordem concluída em ${Math.round(order.duration_minutes / 60)}h desde a abertura.`);
          addN(order, end, "cliente", client.name, "servico_concluido", `Serviço ${protocol} concluído. Obrigado por escolher a NEXO!`);
        }
      }
    } else {
      order.cancelled_at = iso(new Date(approvedAt.getTime() + 3600_000));
      addH(order, new Date(order.cancelled_at), "status", `Status alterado: Aguardando aprovação → Cancelada (cliente desistiu).`, "Gestor Demo");
    }
    order.updated_at = order.completed_at ?? order.started_at ?? order.scheduled_for ?? order.created_at;
    if (!["concluida", "cancelada"].includes(order.status)) openCount[assigned] = (openCount[assigned] ?? 0) + 1;
    orders.push(order);
  });

  return { companies: [company], categories, professionals, clients, requests, orders, history, notifications, executions: [] };
}

/** Solicitações de exemplo usadas pelo botão "Nova solicitação de teste". */
export const SAMPLE_TEST_REQUESTS = [
  { name: "Larissa Teixeira", company: "Ótica Visão Clara", email: "larissa.visaoclara@exemplo.com", phone: "81900334455", service_type: "Manutenção corretiva", description: "Vazamento forte no banheiro dos fundos, água escorrendo para a loja. Precisamos de atendimento hoje pela manhã se possível.", address: "Rua da Aurora, 325 — Recife/PE", urgency: "alta" as Priority },
  { name: "Diego Moraes", company: "Studio Fit Prime", email: "diego.fitprime@exemplo.com", phone: "81900445566", service_type: "Manutenção corretiva", description: "Ar-condicionado split de 24.000 BTUs da sala de spinning parou de gelar e está pingando água. Aulas à tarde.", address: "Rua Padre Carapuceiro, 860 — Recife/PE", urgency: "media" as Priority },
  { name: "Helena Duarte", company: "Contabilidade Duarte", email: "helena.duarte@exemplo.com", phone: "81900556677", service_type: "Suporte técnico", description: "Rede wi-fi caindo a cada 10 minutos, sistema fiscal parado e equipe sem conseguir emitir notas.", address: "Av. Conselheiro Aguiar, 2100 — Recife/PE", urgency: "media" as Priority },
  { name: "Otávio Ramos", company: "Mercadinho Bom Preço", email: "otavio.bompreco@exemplo.com", phone: "81900667788", service_type: "Manutenção corretiva", description: "Tomada do freezer soltando faísca e cheiro de queimado no quadro elétrico. Desligamos o disjuntor por segurança.", address: "Rua Ribeiro de Brito, 45 — Recife/PE", urgency: "alta" as Priority },
  { name: "Beatriz Campos", company: "Escola Pequeno Saber", email: "beatriz.pequenosaber@exemplo.com", phone: "81900778899", service_type: "Limpeza", description: "Limpeza completa das salas e pátio após festa junina, aproximadamente 300 m², disponível sábado pela manhã.", address: "Rua Setúbal, 1200 — Recife/PE", urgency: "baixa" as Priority },
];
