from app.moteurs.gabarit import gabarit


def test_les_reperes_a_un_metre_quatre_vingt_trois() -> None:
    titres = [gabarit(kg, 183).titre for kg in (72, 80, 85, 101)]

    assert titres == ["Lame fine", "Bien gréé", "Costaud", "Titan"]


def test_le_prochain_titre_est_donne_en_kilos() -> None:
    corps = gabarit(80, 183)

    assert (corps.imc, corps.repere_oms) == (23.9, "dans la zone de référence")
    assert (corps.prochain, corps.prochain_kg) == ("Costaud", 83.7)
    assert gabarit(110, 183).prochain is None
