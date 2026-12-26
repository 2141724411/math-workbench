#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
《高数不挂科（上）》docx 解析器（Task 1.2）
- 仅用 Python 标准库（zipfile + xml.etree.ElementTree）
- 输入：命令行参数 docx 路径；输出目录默认 /tmp/buke-extract
- 输出：
    doc.json            段落/表格/浮动对象（含精确版面坐标，单位 EMU）
    wmf-manifest.json   M0001 -> word/media/imageNN.wmf 的稳定映射
    document.txt        人类可读的正文骨架（[Mxxxx] 为公式占位）
用法：
    python3 parse_docx.py /tmp/buke-src.docx /tmp/buke-extract
"""
import json
import os
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing'
A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
WPS = 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape'
WPG = 'http://schemas.microsoft.com/office/word/2010/wordprocessingGroup'
MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006'
V = 'urn:schemas-microsoft-com:vml'
W14 = 'http://schemas.microsoft.com/office/word/2010/wordml'

NS = {'w': W, 'r': R, 'wp': WP, 'a': A, 'wps': WPS, 'wpg': WPG, 'mc': MC, 'v': V}


def q(tag, ns=W):
    return '{%s}%s' % (ns, tag)


def local(tag):
    return tag.split('}', 1)[1] if '}' in tag else tag


def preprocess(root):
    """剔除 mc:Fallback；把 mc:AlternateContent 展开为 mc:Choice 的子节点。"""
    for parent in list(root.iter()):
        i = 0
        while i < len(parent):
            ch = parent[i]
            tag = ch.tag
            if tag == q('Fallback', MC):
                parent.remove(ch)
                continue
            if tag == q('AlternateContent', MC):
                choice = ch.find(q('Choice', MC))
                fallback = ch.find(q('Fallback', MC))
                kids = list(choice) if choice is not None else (list(fallback) if fallback is not None else [])
                parent.remove(ch)
                for k in reversed(kids):
                    parent.insert(i, k)
                i += len(kids)
                continue
            i += 1
    # 展开后递归处理新出现的交替内容（罕见但稳妥）
    for parent in list(root.iter()):
        for ch in list(parent):
            if ch.tag in (q('AlternateContent', MC), q('Fallback', MC)):
                return preprocess(root)
    return root


def parse_rels(zf):
    """rId -> media 相对路径（word/media/...）"""
    s = zf.read('word/_rels/document.xml.rels').decode('utf-8')
    rels = {}
    for m in re.finditer(r'<Relationship[^>]*>', s):
        tag = m.group(0)
        rid = re.search(r'Id="([^"]+)"', tag)
        tgt = re.search(r'Target="([^"]+)"', tag)
        if rid and tgt:
            t = tgt.group(1)
            t = t.replace('\\', '/')
            if t.startswith('/'):
                t = t.lstrip('/')
            elif not t.startswith('word/'):
                t = 'word/' + t
            rels[rid.group(1)] = t
    return rels


class Extractor:
    def __init__(self, rels, wmf_manifest):
        self.rels = rels
        self.wmf_manifest = wmf_manifest  # media path -> M-id
        self.paras = []        # 正文主文档流段落
        self.tables = []
        self.floats = []       # 浮动对象
        self._float_ids = {}   # id(txbxContent element) -> fid
        self._pending_anchors = []  # (fid, anchorElement)
        self.para_count = 0

    # ---------------- 公式编号 ----------------
    def mid(self, media_path):
        if media_path not in self.wmf_manifest:
            self.wmf_manifest[media_path] = 'M%04d' % (len(self.wmf_manifest) + 1)
        return self.wmf_manifest[media_path]

    # ---------------- 文本流 ----------------
    def walk_inline(self, el, parts):
        for ch in el:
            tag = ch.tag
            ln = local(tag)
            if ln == 'txbxContent':
                fid = self.register_float(ch)
                parts.append('⟦FLOAT:%d⟧' % fid)
                continue
            if ln == 'pPr' or ln == 'rPr' or ln == 'instrText' or ln == 'delText':
                continue
            if tag == q('t'):
                parts.append(ch.text or '')
            elif tag == q('tab'):
                parts.append(' ')
            elif tag == q('br') or tag == q('cr'):
                parts.append(' ')
            elif tag == q('noBreakHyphen'):
                parts.append('-')
            elif tag == q('imagedata', V):
                rid = ch.get(q('id', R))
                mp = self.rels.get(rid, '')
                if mp.lower().endswith('.wmf'):
                    parts.append('[%s]' % self.mid(mp))
                elif mp:
                    parts.append('[WMF?:%s]' % os.path.basename(mp))
            elif tag == q('blip', A):
                rid = ch.get(q('embed', R))
                mp = self.rels.get(rid, '')
                parts.append('[PIC:%s]' % os.path.basename(mp))
            else:
                self.walk_inline(ch, parts)

    def para_info(self, p):
        """返回 (text, fontSizePt, boldFlag, hasImage)"""
        parts = []
        self.walk_inline(p, parts)
        text = ''.join(parts)
        text = re.sub(r'[ \t\u00a0]+', ' ', text).strip()
        szs = []
        for sz in p.iter(q('sz')):
            v = sz.get(q('val'))
            if v and v.isdigit():
                szs.append(int(v) / 2.0)
        bold = any(True for _ in p.iter(q('b')))
        return text, (max(szs) if szs else None), bold

    # ---------------- 浮动对象 ----------------
    def register_float(self, txbx, anchor=None):
        key = id(txbx)
        if key in self._float_ids:
            return self._float_ids[key]
        fid = len(self.floats) + 1
        self._float_ids[key] = fid
        parts = []
        self.walk_float_text(txbx, parts)
        text = ''.join(parts)
        items = self._items_from_text(text)
        rec = {
            'fid': fid,
            'anchorParaIdx': max(0, self.para_count - 1),
            'abs_x': 0, 'abs_y': 0, 'abs_w': 0, 'abs_h': 0,
            'raw': text,
            'text': text.replace('\u00a0', ' ').strip(),
            'items': items,
        }
        self.floats.append(rec)
        if anchor is not None:
            rec['_anchor'] = anchor
        return fid

    def walk_float_text(self, el, parts):
        for ch in el:
            tag = ch.tag
            ln = local(tag)
            if ln in ('txbxContent',):
                # 文本框不会再嵌套文本框（若有则合并文本）
                self.walk_float_text(ch, parts)
                continue
            if tag == q('t'):
                parts.append(ch.text or '')
            elif tag == q('tab'):
                parts.append(' ')
            elif tag == q('br') or tag == q('cr'):
                parts.append(' ')
            elif tag == q('imagedata', V):
                rid = ch.get(q('id', R))
                mp = self.rels.get(rid, '')
                if mp.lower().endswith('.wmf'):
                    parts.append('[%s]' % self.mid(mp))
                elif mp:
                    parts.append('[WMF?:%s]' % os.path.basename(mp))
            elif tag == q('blip', A):
                rid = ch.get(q('embed', R))
                mp = self.rels.get(rid, '')
                parts.append('[PIC:%s]' % os.path.basename(mp))
            else:
                self.walk_float_text(ch, parts)

    @staticmethod
    def _items_from_text(text):
        out = []
        for m in re.finditer(r'\[(M\d{4})\]|(⟦FLOAT:\d+⟧)|(\[PIC:[^\]]+\])|([^\[⟦]+)', text):
            if m.group(1):
                out.append({'k': 'm', 'v': m.group(1)})
            elif m.group(2):
                out.append({'k': 'f', 'v': m.group(2)})
            elif m.group(3):
                out.append({'k': 'pic', 'v': m.group(3)})
            else:
                t = m.group(4)
                if t:
                    out.append({'k': 't', 'v': t.replace('\u00a0', ' ')})
        return out

    # ---------------- 坐标计算 ----------------
    def collect_anchors(self, body):
        """在最外层（未被嵌套 tbx 的）wp:anchor 上计算浮动框坐标。"""
        for anchor in body.iter(q('anchor', WP)):
            # 跳过位于某个 txbxContent 内的锚点（嵌套文本框）
            self._calc_anchor(anchor)

    def _calc_anchor(self, anchor):
        posH = anchor.find(q('positionH', WP))
        posV = anchor.find(q('positionV', WP))
        ext = anchor.find(q('extent', WP))
        ax = 0.0
        ay = 0.0
        if posH is not None:
            off = posH.find(q('posOffset', WP))
            if off is not None and off.text:
                try:
                    ax = float(off.text)
                except ValueError:
                    ax = 0.0
        if posV is not None:
            off = posV.find(q('posOffset', WP))
            if off is not None and off.text:
                try:
                    ay = float(off.text)
                except ValueError:
                    ay = 0.0
        aw = float(ext.get('cx')) if ext is not None and ext.get('cx') else 0.0
        ah = float(ext.get('cy')) if ext is not None and ext.get('cy') else 0.0

        # 情况 1：组合图形 wpg:wgp —— 逐个子形状换算坐标
        wgp = anchor.find('.//' + q('wgp', WPG))
        if wgp is not None:
            grp_spPr = wgp.find(q('grpSpPr', WPG))
            gx, gy, gcx, gcy, chx, chy, chcx, chcy = ax, ay, aw, ah, 0.0, 0.0, aw, ah
            if grp_spPr is not None:
                xfrm = grp_spPr.find(q('xfrm', A))
                if xfrm is not None:
                    off = xfrm.find(q('off', A))
                    extn = xfrm.find(q('ext', A))
                    choff = xfrm.find(q('chOff', A))
                    chext = xfrm.find(q('chExt', A))
                    if off is not None:
                        gx, gy = float(off.get('x', 0)), float(off.get('y', 0))
                    if extn is not None:
                        gcx, gcy = float(extn.get('cx', aw)), float(extn.get('cy', ah))
                    if choff is not None:
                        chx, chy = float(choff.get('x', 0)), float(choff.get('y', 0))
                    if chext is not None:
                        chcx, chcy = float(chext.get('cx', gcx)), float(chext.get('cy', gcy))
            sx = (gcx / chcx) if chcx else 1.0
            sy = (gcy / chcy) if chcy else 1.0
            for wsp in wgp.iter(q('wsp', WPS)):
                tx = wsp.find(q('txbx', WPS))
                if tx is None:
                    continue
                tb = tx.find(q('txbxContent', W))
                if tb is None:
                    continue
                fid = self._float_ids.get(id(tb))
                if fid is None:
                    # 浮框没在正文流里被登记（极端情况），此时也登记
                    fid = self.register_float(tb)
                rec = self.floats[fid - 1]
                # 找该子形状自身的 a:xfrm
                spPr = wsp.find(q('spPr', WPS))
                cx = cy = cw = ch = None
                if spPr is not None:
                    xfrm = spPr.find(q('xfrm', A))
                    if xfrm is not None:
                        off = xfrm.find(q('off', A))
                        extn = xfrm.find(q('ext', A))
                        if off is not None and extn is not None:
                            cx, cy = float(off.get('x', 0)), float(off.get('y', 0))
                            cw, ch = float(extn.get('cx', 0)), float(extn.get('cy', 0))
                if cx is None:
                    cx, cy, cw, ch = chx, chy, chcx, chcy
                abs_x = ax + (cx - chx) * sx
                abs_y = ay + (cy - chy) * sy
                abs_w = cw * sx
                abs_h = ch * sy
                rec.update({'abs_x': round(abs_x), 'abs_y': round(abs_y), 'abs_w': round(abs_w), 'abs_h': round(abs_h), 'group': True})
            return

        # 情况 2：独立形状或直接 txbxContent
        tb = anchor.find('.//' + q('txbxContent', W))
        if tb is not None:
            fid = self._float_ids.get(id(tb))
            if fid is None:
                fid = self.register_float(tb)
            rec = self.floats[fid - 1]
            rec.update({'abs_x': round(ax), 'abs_y': round(ay), 'abs_w': round(aw), 'abs_h': round(ah), 'group': False})

    # ---------------- 表格 ----------------
    def parse_table(self, tbl):
        rows = []
        for tr in tbl.findall(q('tr')):
            cells = []
            for tc in tr.findall(q('tc')):
                tcPr = tc.find(q('tcPr'))
                span = 1
                vm = None
                if tcPr is not None:
                    gs = tcPr.find(q('gridSpan'))
                    if gs is not None and gs.get(q('val')):
                        span = int(gs.get(q('val')))
                    v = tcPr.find(q('vMerge'))
                    if v is not None:
                        vm = v.get(q('val')) or 'continue'
                parts = []
                for p in tc.findall(q('p')):
                    self.para_count += 1
                    t, sz, b = self.para_info(p)
                    if t:
                        parts.append(t)
                cells.append({'text': ' '.join(parts), 'span': span, 'vmerge': vm})
            rows.append(cells)
        return rows

    # ---------------- 主流程 ----------------
    def run(self, body):
        for child in body:
            if child.tag == q('p'):
                self.para_count += 1
                text, sz, bold = self.para_info(child)
                self.paras.append({
                    'idx': self.para_count - 1,
                    'text': text,
                    'size': sz,
                    'bold': bold,
                })
            elif child.tag == q('tbl'):
                rows = self.parse_table(child)
                self.tables.append({'afterParaIdx': len(self.paras) - 1, 'rows': rows})


def main():
    docx_path = sys.argv[1] if len(sys.argv) > 1 else '/tmp/buke-src.docx'
    out_dir = sys.argv[2] if len(sys.argv) > 2 else '/tmp/buke-extract'
    os.makedirs(out_dir, exist_ok=True)

    zf = zipfile.ZipFile(docx_path)
    rels = parse_rels(zf)
    xml = zf.read('word/document.xml')
    root = ET.fromstring(xml)
    preprocess(root)
    body = root.find(q('body'))

    ex = Extractor(rels, {})
    ex.run(body)
    ex.collect_anchors(body)

    # 建立 浮动框 -> 未登记的锚点坐标（独立 v:shape/textbox 不走 wp:anchor 的极少）
    floats = ex.floats
    out = {
        'source': os.path.basename(docx_path),
        'paras': ex.paras,
        'tables': ex.tables,
        'floats': [{k: v for k, v in f.items() if not k.startswith('_')} for f in floats],
    }
    with open(os.path.join(out_dir, 'doc.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    with open(os.path.join(out_dir, 'wmf-manifest.json'), 'w', encoding='utf-8') as f:
        json.dump(ex.wmf_manifest, f, ensure_ascii=False, indent=1)

    with open(os.path.join(out_dir, 'document.txt'), 'w', encoding='utf-8') as f:
        last_tbl = 0
        for p in ex.paras:
            flags = []
            if p['bold']:
                flags.append('B')
            if p['size']:
                flags.append(str(int(p['size']) if p['size'] == int(p['size']) else p['size']))
            f.write('[%04d|%s] %s\n' % (p['idx'], ','.join(flags) or '-', p['text']))
            # 表格紧随其后
            while last_tbl < len(ex.tables) and ex.tables[last_tbl]['afterParaIdx'] == p['idx']:
                tb = ex.tables[last_tbl]
                f.write('  <TABLE %d>\n' % last_tbl)
                for row in tb['rows']:
                    f.write('    | ' + ' | '.join(c['text'] for c in row) + ' |\n')
                f.write('  </TABLE>\n')
                last_tbl += 1

    print('paras=%d tables=%d floats=%d wmf=%d' % (len(ex.paras), len(ex.tables), len(floats), len(ex.wmf_manifest)))


if __name__ == '__main__':
    main()
