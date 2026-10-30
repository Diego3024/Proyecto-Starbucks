"""Business invariants for the synthetic cohort; no connection to an ERP."""
import hashlib
import json
import unittest
from collections import defaultdict
from pathlib import Path

from generar_enero_2026 import generate, cents, D


class JanuaryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        catalog = json.loads((Path(__file__).resolve().parents[2] / 'dolibarr/demomercadopago/web-products.json').read_text(encoding='utf-8'))
        cls.context = {
            'products': [dict(p, rowid=i, tosell=1, tobatch=0, tva_tx='18') for i, p in enumerate(catalog, 1)],
            'sedes': [{'id': i, 'fk_entrepot': i + 1} for i in range(1, 7)],
            'suppliers': [{'rowid': i} for i in range(1001, 1004)],
            'customers': [{'rowid': i, 'import_key': 'SBPEDEMO261023'} for i in range(1, 121)],
        }
        cls.plan = generate(cls.context)

    def test_repeatable_and_seed_changes(self):
        digest = lambda p: hashlib.sha256(json.dumps(p, sort_keys=True).encode()).hexdigest()
        self.assertEqual(digest(self.plan), digest(generate(self.context)))
        self.assertNotEqual(digest(self.plan), digest(generate(self.context, 20260131)))

    def test_month_scope_and_variation(self):
        p = self.plan
        for group in ['sales', 'open_orders', 'purchases', 'receipts', 'inventories', 'movements', 'tickets']:
            self.assertTrue(all(r['at'].startswith('2026-01-') for r in p[group]))
        daily = defaultdict(int)
        for s in p['sales']:
            daily[s['at'][:10]] += 1
        self.assertEqual(len(daily), 31)
        self.assertGreater(len(set(daily.values())), 15)
        self.assertEqual(len({s['warehouse'] for s in p['sales']}), 6)
        self.assertEqual({l['product'] for s in p['sales'] for l in s['lines']}, {pr['id'] for pr in p['products']})
        self.assertFalse(any(pr['ref'] == 'PRUEBA-YAPE-1SOL' for pr in p['products']))
        self.assertGreater(sum(not s['paid'] for s in p['sales']), 0)
        self.assertGreater(sum(s['paid'] for s in p['sales']), 0)

    def test_financial_rounding(self):
        for group in ['sales', 'open_orders', 'purchases', 'receipts']:
            for obj in self.plan[group]:
                for l in obj['lines']:
                    net = cents(D(l['unit_ht']) * l['qty'] * (1 - D(l['discount']) / 100))
                    tax = cents(D(net) / 100 * D(l['vat']) / 100)
                    self.assertEqual((l['net'], l['tax'], l['gross']), (net, tax, net + tax))

    def test_stock_at_every_movement_and_inventory(self):
        balances = defaultdict(int)
        counts = {i['key']: i for i in self.plan['inventories']}
        for m in self.plan['movements']:
            key = m['warehouse'], m['product']
            if m['origin'] == 'inventory':
                l = next(l for l in counts[m['origin_key']]['lines'] if l['product'] == m['product'])
                self.assertEqual(balances[key], l['theoretical'])
                self.assertEqual(m['qty'], l['difference'])
            balances[key] += m['qty']
            self.assertGreaterEqual(balances[key], 0)
        for c in self.plan['closing']:
            self.assertEqual(balances[c['warehouse'], c['product']], c['qty'])
        self.assertEqual(len(counts), 24)
        for i in counts.values():
            for l in i['lines']:
                self.assertEqual(l['counted'] - l['theoretical'], l['difference'])
                if i['at'].startswith('2026-01-31'):
                    self.assertEqual(balances[i['warehouse'], l['product']], l['counted'])

    def test_receipts_and_pending_purchases(self):
        ordered = {(o['key'], l['product']): l['qty'] for o in self.plan['purchases'] for l in o['lines']}
        received = defaultdict(int)
        pos = {o['key']: o for o in self.plan['purchases']}
        for rec in self.plan['receipts']:
            self.assertGreaterEqual(rec['at'], pos[rec['po_key']]['at'])
            for l in rec['lines']:
                key = rec['po_key'], l['product']
                received[key] += l['qty']
                self.assertLessEqual(received[key], ordered[key])
        self.assertTrue(any(received[k] < q for k, q in ordered.items()))

    def test_customer_order_partial_delivery(self):
        orders = {o['key']: o for o in self.plan['open_orders']}
        partial = [s for s in self.plan['sales'] if s.get('partial')]
        self.assertTrue(partial)
        for sale in partial:
            order = orders[sale['order_key']]
            self.assertEqual(order['status'], 2)
            quantities = {l['product']: l['qty'] for l in order['lines']}
            for l in sale['lines']:
                self.assertLess(l['qty'], quantities[l['product']])

    def test_support_ticket_lifecycle(self):
        closed = [t for t in self.plan['tickets'] if t['status'] == 8]
        self.assertTrue(closed)
        self.assertLess(len(closed), len(self.plan['tickets']))
        for t in closed:
            self.assertGreater(t['closed'], t['at'])
            self.assertTrue(t['closed'].startswith('2026-01-'))


if __name__ == '__main__':
    unittest.main()
