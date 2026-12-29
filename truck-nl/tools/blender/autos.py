"""Alle echte modellen in het verkeer. Elke functie geeft de losse onderdelen [body, wielen...] terug."""
def _enyaq(**k): from autos_enyaq import enyaq; return enyaq(**k)
def _picanto(**k): from autos_picanto import picanto; return picanto(**k)
ALL = {
    'enyaq': lambda: _enyaq(),
    'picanto': lambda: _picanto(),
    'pol_enyaq': lambda: _enyaq(politie=True),
}
