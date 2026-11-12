#!/usr/bin/env python3
"""Черновик смысла параметров по имени ключа → out/balance/meaning.tsv.

Дописывает ТОЛЬКО строки, которых в таблице ещё нет (ручные правки не трогает). Все такие смыслы — по имени ключа,
пометка ❓ и source «имя ключа»; кусок, разбирающий код чтения, заменяет их на 📖/✅ со ссылкой на функцию.
Запуск: после out/params (нужен out/balance/params.tsv), затем снова out/params, чтобы смысл попал в params.tsv.
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

RES = {'WOOD': 'дерево', 'STONE': 'камень', 'JEWEL': 'драгоценности', 'GOLD': 'золото', 'JADE': 'нефрит',
       'CORN': 'кукуруза', 'MEAT': 'мясо', 'JEWELRY': 'драгоценности', 'BUILD': 'стройматериалы'}
# венгерские названия профессий (по словарю, ❓)
PROF = {'FAVAGO': 'лесоруб (favágó)', 'BANYASZ': 'шахтёр (bányász)', 'KEZMUVES': 'ремесленник (kézműves)',
        'FARMER': 'земледелец', 'EPITO': 'строитель (építő)', 'KARDOS': 'мечник (kardos)', 'DARDAS': 'копейщик (dárdás)',
        'IJASZ': 'лучник (íjász)', 'MOJAGUAR': 'мастер ягуаров', 'LAMADRIVER': 'погонщик лам', 'SPY': 'шпион',
        'TRADER': 'торговец'}
SIZE = {'SMALL': 'малой', 'MIDDLE': 'средней', 'BIG': 'большой'}
SPHERE = {'Sun': 'Солнца', 'Moon': 'Луны', 'Star': 'Звёзд', 'Nature': 'Природы', 'Soul': 'Души', 'Vampire': 'вампира'}
SPELL_ATTR = {'Wound': 'урон', 'WoundFrame': 'период урона (кадров?)', 'EndTime': 'длительность', 'Heal': 'лечение',
              'HealFrame': 'период лечения (кадров?)', 'ModifyAttack': 'изменение атаки', 'ModifyAtt': 'изменение атаки',
              'ModifyDef': 'изменение защиты', 'ModifyDefense': 'изменение защиты', 'ModifyHP': 'изменение здоровья',
              'Radius': 'радиус', 'FlyTime': 'время полёта', 'Dist': 'дистанция', 'AliveTime': 'время жизни',
              'ShieldPercent': 'щит, %', 'Warriors': 'число воинов', 'Beasts': 'число зверей', 'BlindTime': 'время ослепления',
              'StarCount': 'число звёзд', 'Percent': 'процент', 'MagicResPercent': 'сопротивление магии, %',
              'MissileResistancePercent': 'сопротивление снарядам, %', 'MagicResistancePercent': 'сопротивление магии, %',
              'HitHealPercent': 'лечение от удара, %', 'VRADIUS': 'радиус обзора'}
STAT = {'HP': 'здоровье', 'ST': 'выносливость', 'ATT': 'атака', 'DEF': 'защита'}


def guess(cls, key):
    m = re.fullmatch(r'(\w+?)_(WOOD|STONE|JEWEL)', key)
    if cls == 'Buildings' and m:
        return f'цена постройки {m.group(1)}: {RES[m.group(2)]}'
    m = re.fullmatch(r'(\w+?)_ROOM_FOR_PEOPLE', key)
    if m:
        return f'вместимость здания {m.group(1)} (людей)'
    m = re.fullmatch(r'(\w+?)_STORING_CAPACITY', key)
    if m:
        return f'ёмкость склада здания {m.group(1)}'
    m = re.fullmatch(r'(\w+?)_STARTRESOURCE', key)
    if m:
        return f'начальный запас ресурса в месторождении {m.group(1)}'
    m = re.fullmatch(r'(\w+?)_LEARN_IN_DAYS(?:_IN_(SMALL|MIDDLE|BIG))?', key)
    if m:
        who = PROF.get(m.group(1)) or (f'жрец {m.group(1)[3:]}-й сферы (pap)' if m.group(1).startswith('PAP') else m.group(1))
        return f'дней обучения: {who}' + (f' в {SIZE[m.group(2)]} школе' if m.group(2) else '')
    m = re.fullmatch(r'(Sun|Moon|Star|Nature|Soul|Vampire)(\d)_(MannaCost|Range)', key)
    if m:
        return f'заклинание {SPHERE[m.group(1)]} {m.group(2)}: ' + ('цена в мане' if m.group(3) == 'MannaCost' else 'дальность')
    m = re.fullmatch(r'(Sun|Moon|Star|Nature|Soul|Vampire)(\d)_(\w+)', key)
    if m and m.group(3) in SPELL_ATTR:
        return f'заклинание {SPHERE[m.group(1)]} {m.group(2)}: {SPELL_ATTR[m.group(3)]}'
    m = re.fullmatch(r'(SLAVE|FARMER|LAMBERJACK|MINER|CRAFTSMAN)_(\w+)_HOURS', key)
    if m and m.group(2) in RES:
        who = {'SLAVE': 'раб', 'FARMER': 'земледелец', 'LAMBERJACK': 'лесоруб', 'MINER': 'шахтёр', 'CRAFTSMAN': 'ремесленник'}[m.group(1)]
        return f'часов работы ({who}) на единицу ресурса «{RES[m.group(2)]}»'
    m = re.fullmatch(r'BUILDINTIME_(SLAVE|BUILDER)_(\w+)', key)
    if m and m.group(2) in RES:
        return f'время стройки на единицу «{RES[m.group(2)]}» ({"раб" if m.group(1) == "SLAVE" else "строитель"})'
    m = re.fullmatch(r'(\w+)_TRANSPORT_PERCENT', key)
    if m and m.group(1) in RES:
        return f'процент при переноске «{RES[m.group(1)]}»'
    m = re.fullmatch(r'HERO(\d+)_MOD_(HP|ST|ATT|DEF)', key)
    if m:
        return f'герой {m.group(1)}: модификатор «{STAT[m.group(2)]}»'
    m = re.fullmatch(r'(\w+)_PRICE', key)
    if cls == 'Network' and m:
        return f'цена юнита {m.group(1)} (секция Network, но читается в Prophecy)'
    m = re.fullmatch(r'MISSION_(\d+)_(YEAR|MONTH)LEFT', key)
    if m:
        return f'срок задания {m.group(1)} ({"лет" if m.group(2) == "YEAR" else "месяцев"})'
    m = re.fullmatch(r'TRIBE(\d)_CAST_TIME', key)
    if m:
        return f'племя {m.group(1)}: время заклинания (каста)'
    if key.endswith('_STAMINA') and not key.startswith('MIN_'):
        return f'изменение выносливости: {key[:-8].lower()}'
    fixed = {
        'CORNSTRENGTH': 'сытость от единицы кукурузы', 'MEATSTRENGTH': 'сытость от единицы мяса',
        'STARVINGHPPERDAY': 'потеря здоровья в день при голоде', 'MAX_MANA': 'максимум маны',
        'START_MANA': 'начальная мана', 'XP_FOR_KILL': 'опыт за убийство', 'XP_PER_HIT_HP': 'опыт за единицу нанесённого урона',
        'MANA_TO_EXPERIENCE_PERCENT': 'опыт жрецу = мана заклинания × процент / 100 (cSpell, FUN_08157ce0 📖)',
        'SPEAR_SPEED': 'скорость копья', 'ARROW_SPEED': 'скорость стрелы', 'BULLET_SPEED': 'скорость пули',
        'ROCKET_SPEED': 'скорость ракеты', 'SPAIN_ENTER_YEAR': 'год прихода испанцев',
        'SPEED_PERCENT_IN_FOREST': 'скорость в лесу, %', 'SPEED_PERCENT_IN_SWAMP': 'скорость в болоте, %',
        'SPEED_PERCENT_IN_DESERT': 'скорость в пустыне, %', 'VRADIUS_PERCENT_IN_FOREST': 'радиус обзора в лесу, %',
        'POISONDAMAGE': 'урон ядом', 'LAMA_LOAD': 'груз ламы',
        'SELECTBOX_R': 'цвет рамки выделения, R', 'SELECTBOX_G': 'цвет рамки выделения, G', 'SELECTBOX_B': 'цвет рамки выделения, B',
        'VIEWBOX_R': 'цвет рамки обзора, R', 'VIEWBOX_G': 'цвет рамки обзора, G', 'VIEWBOX_B': 'цвет рамки обзора, B',
        'LIGHT_INTENSITY': 'яркость света (графика)', 'SHADOW_INTENSITY': 'яркость тени (графика)',
        'HOSPITAL1_Heals': 'лечение в больнице 1', 'HOSPITAL2_Heals': 'лечение в больнице 2', 'HOSPITAL3_Heals': 'лечение в больнице 3',
        'ATTACK_MUL_IN_FORMATION': 'множитель атаки в строю, %', 'DEFENSE_MUL_IN_FORMATION': 'множитель защиты в строю, %',
        'STAMINA_MUL_IN_FORMATION': 'множитель выносливости в строю, %',
    }
    return fixed.get(key)


def main():
    path = os.path.join(OUT, 'balance/meaning.tsv')
    have = read_tsv(path)
    keys = {(r['class'], r['key']) for r in read_names('meaning', warn=False)}   # и meaning.<область>.tsv
    rows = list(have)
    n = 0
    for r in read_tsv(os.path.join(OUT, 'balance/params.tsv')):
        if (r['cls'], r['key']) in keys or not r['status'].startswith('Prophecy'):
            continue
        g = guess(r['cls'], r['key'])
        if g:
            rows.append(dict({'class': r['cls'], 'key': r['key'], 'meaning': g, 'mark': '❓' if '📖' not in g else '',
                              'source': 'имя ключа' + (' + код' if '📖' in g else '')}))
            n += 1
    write_tsv(path, ['class', 'key', 'meaning', 'mark', 'source'], rows, comments=[
        'Смысл параметров баланса (ручная таблица; params.py подставляет её в колонку meaning params.tsv).',
        'mark: ✅ эталон / 📖 по коду (укажи функцию в source) / ❓ догадка. source: имя ключа / код <адрес> / эталон / …',
        'Черновые строки «имя ключа ❓» сделал src/seed_meaning.py; заменяйте их по мере разбора кода чтения.',
    ])
    print(f'добавлено строк: {n}; всего: {len(rows)}')


if __name__ == '__main__':
    main()
