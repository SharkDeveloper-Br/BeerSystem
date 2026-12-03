// Impressão de recibo de pedido (uso no navegador).
// Cada impressão gera uma via numerada (Via 1, Via 2, ...) controlada no servidor.

export interface ReciboItem {
  produtoNome: string;
  quantidade: number;
  unidadeNome: string | null;
  precoUnit: number;
  subtotal: number;
  observacao: string | null;
}

export interface Recibo {
  numero: string;
  via: number;
  usuarioNome: string;
  adegaNome: string | null;
  createdAt: string;
  total: number;
  formaPagamento?: 'DINHEIRO' | 'PIX' | 'CARTAO';
  valorRecebido?: number | null;
  troco?: number | null;
  manual: boolean;
  itens: ReciboItem[];
}

const brl = (v: number) => `R$ ${Number(v ?? 0).toFixed(2).replace('.', ',')}`;

const formaLabel: Record<string, string> = { DINHEIRO: 'Dinheiro', PIX: 'Pix', CARTAO: 'Cartão' };

const esc = (s: string) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const fmtDataHora = (iso: string) => {
  if (!iso) return '';
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
};

export function montarHtmlRecibo(r: Recibo): string {
  const linhas = (r.itens ?? [])
    .map((it) => {
      const qtd = Number(it.quantidade ?? 0);
      const qtdTxt = Number.isInteger(qtd) ? String(qtd) : qtd.toFixed(2).replace('.', ',');
      const unid = it.unidadeNome ? ` ${esc(it.unidadeNome)}` : '';
      const obs = it.observacao ? `<div class="obs">${esc(it.observacao)}</div>` : '';
      return `<tr>
        <td class="desc">${qtdTxt}x${unid} ${esc(it.produtoNome)}<div class="unit">${brl(it.precoUnit)} cada</div>${obs}</td>
        <td class="val">${brl(it.subtotal)}</td>
      </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8" />
<title>Pedido ${esc(r.numero)} - Via ${r.via}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Courier New', monospace; color: #000; background: #fff; width: 72mm; margin: 0 auto; font-size: 12px; }
  h1 { font-size: 15px; text-align: center; margin: 0 0 2px; letter-spacing: 1px; }
  .sub { text-align: center; font-size: 11px; margin-bottom: 6px; }
  .via { text-align: center; font-weight: bold; font-size: 16px; border: 2px solid #000; padding: 3px 0; margin: 6px 0; letter-spacing: 2px; }
  .info { font-size: 11px; margin: 4px 0; }
  .info div { display: flex; justify-content: space-between; gap: 6px; }
  hr { border: none; border-top: 1px dashed #000; margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { vertical-align: top; padding: 2px 0; font-size: 12px; }
  td.val { text-align: right; white-space: nowrap; padding-left: 6px; }
  .unit, .obs { font-size: 10px; }
  .total { display: flex; justify-content: space-between; font-size: 15px; font-weight: bold; margin-top: 6px; }
  .rodape { text-align: center; font-size: 10px; margin-top: 10px; }
</style></head>
<body>
  <h1>BEER SYSTEM</h1>
  ${r.adegaNome ? `<div class="sub">${esc(r.adegaNome)}</div>` : ''}
  <div class="via">VIA ${r.via}</div>
  <div class="info">
    <div><span>Pedido</span><span>#${esc(r.numero)}</span></div>
    <div><span>Data/hora</span><span>${fmtDataHora(r.createdAt)}</span></div>
    <div><span>Usuário</span><span>${esc(r.usuarioNome)}</span></div>
    ${r.manual ? '<div><span>Origem</span><span>Lançamento manual</span></div>' : ''}
  </div>
  <hr />
  <table>${linhas}</table>
  <hr />
  <div class="total"><span>VALOR PAGO</span><span>${brl(r.total)}</span></div>
  <div class="info">
    ${r.formaPagamento ? `<div><span>Pagamento</span><span>${formaLabel[r.formaPagamento] ?? ''}</span></div>` : ''}
    ${r.troco != null ? `<div><span>Recebido</span><span>${brl(r.valorRecebido ?? 0)}</span></div>
    <div><span><b>TROCO</b></span><span><b>${brl(r.troco)}</b></span></div>` : ''}
  </div>
  <div class="rodape">Impresso em ${fmtDataHora(new Date().toISOString())}</div>
</body></html>`;
}

// Busca o recibo (registrando a via) e abre a janela de impressão.
export async function imprimirPedido(id: string): Promise<Recibo> {
  const res = await fetch(`/api/recibo/${id}`, { method: 'POST' });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error ?? 'Erro ao gerar o recibo');
  const recibo = data as Recibo;
  const html = montarHtmlRecibo(recibo);

  // iframe oculto: funciona também quando o navegador bloqueia pop-ups
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    throw new Error('Não foi possível abrir a impressão');
  }
  doc.open();
  doc.write(html);
  doc.close();
  const janela = iframe.contentWindow!;
  setTimeout(() => {
    janela.focus();
    janela.print();
    setTimeout(() => {
      if (iframe.parentNode) document.body.removeChild(iframe);
    }, 1000);
  }, 250);

  return recibo;
}
