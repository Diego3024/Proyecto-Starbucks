import unittest
from collections import defaultdict
import test_enero_2026 as january
from generar_febrero_2026 import generate, validate

class FebruaryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        january.JanuaryTests.setUpClass()
        cls.context=dict(january.JanuaryTests.context)
        cls.context['products']=[dict(p,pmp='4.50') for p in cls.context['products']]
        cls.context['stock']=[{'fk_product':p['rowid'],'fk_entrepot':w,'reel':5} for p in cls.context['products'] if p['ref']!='PRUEBA-YAPE-1SOL' for w in range(2,8)]
        cls.plan=generate(cls.context)
    def test_opening_stock_and_counts(self):
        p=self.plan;validate(p)
        self.assertEqual(len({s['at'][:10] for s in p['sales']}),28)
        self.assertEqual(sum(x['qty'] for x in p['initial']),1500)
        self.assertEqual(len(p['inventories']),24)
        balances=defaultdict(int,{(x['warehouse'],x['product']):x['qty'] for x in p['initial']})
        for m in p['movements']:
            balances[m['warehouse'],m['product']]+=m['qty'];self.assertGreaterEqual(balances[m['warehouse'],m['product']],0)
        for x in p['closing']:self.assertEqual(balances[x['warehouse'],x['product']],x['qty'])
        for inv in p['inventories']:
            if inv['at'].startswith('2026-02-28'):
                for l in inv['lines']:self.assertEqual(l['counted'],balances[inv['warehouse'],l['product']])
    def test_repeatability_and_month(self):
        self.assertEqual(self.plan,generate(self.context))
        for group in ['sales','purchases','receipts','inventories','movements','tickets','open_orders']:
            self.assertTrue(all(x['at'].startswith('2026-02-') for x in self.plan[group]))
        self.assertTrue(all(t['closed'] is None or t['closed'].startswith('2026-02-') for t in self.plan['tickets']))
    def test_purchase_bounds(self):
        ordered={(o['key'],l['product']):l['qty'] for o in self.plan['purchases'] for l in o['lines']}
        received=defaultdict(int)
        for rec in self.plan['receipts']:
            for l in rec['lines']:received[rec['po_key'],l['product']]+=l['qty']
        self.assertTrue(all(q<=ordered[k] for k,q in received.items()))
if __name__=='__main__':unittest.main()
