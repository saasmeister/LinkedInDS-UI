"""Alle echte modellen in het verkeer. Elke functie geeft de losse onderdelen [body, wielen...] terug."""
def _enyaq(**k): from autos_enyaq import enyaq; return enyaq(**k)
def _los(n):
    """gewone modellen: elk een eigen bestand autos_<naam>.py met een functie <naam>()"""
    def f(): import importlib; return getattr(importlib.import_module('autos_' + n), n)()
    return f
def _motor(n): import motoren; return motoren.ALL[n]()
def _fiets(n): import fietsen; return fietsen.ALL[n]()
ALL = {
    'enyaq': lambda: _enyaq(),
    **{n: _los(n) for n in ('picanto', 'yaris', 'corolla', 'ycross', 'proace', 'proacemax')},
    'pol_enyaq': lambda: _enyaq(politie=True),
    **{n: lambda n=n: _motor(n) for n in ('r1250rt', 'pol_r1250rt', 'z900', 'r1250gs')},
    **{n: lambda n=n: _fiets(n) for n in ('fopa', 'foma', 'fstad', 'febike', 'fsport', 'fbak', 'ffat')},
}
