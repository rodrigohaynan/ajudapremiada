// A integração com Mercado Pago foi desativada: o pagamento é feito por Pix
// direto para a chave do organizador, com o valor já preenchido.
Deno.serve(() =>
  new Response(JSON.stringify({ error: "Integração desativada." }), {
    status: 410,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  })
);
