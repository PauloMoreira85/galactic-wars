import { strToU8, zipSync } from "fflate";
import type { AdminContact } from "../api";

const stamp = new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"medium"});
const date = (iso:string|null) => iso ? stamp.format(new Date(iso)) : "";
const header = ["Nome completo","Líder","E-mail","Celular","Inscrito","Planeta","Coordenadas","Raça","Último acesso (Brasília)","Cadastro (Brasília)","Inscrição (Brasília)"];
const widths = [34,22,38,21,12,24,16,16,26,26,26];

function xml(value:string) {
  return value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,"")
    .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

// Uma única folha de texto. Inline strings preservam o DDI e não executam fórmulas.
function workbook(rows:string[][]) {
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006";
  const xlsx = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const sheetRows = rows.map((row,i)=>
    `<row r="${i+1}">${row.map((v,j)=>
      `<c r="${String.fromCharCode(65+j)}${i+1}" t="inlineStr" s="${i===0?1:0}"><is><t xml:space="preserve">${xml(v)}</t></is></c>`
    ).join("")}</row>`
  ).join("");
  const columns = widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join("");
  const range = "A1:"+String.fromCharCode(64+header.length)+rows.length;
  const bytes = zipSync({
    "[Content_Types].xml": strToU8(`<Types xmlns="${pkg}/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="${xlsx}.sheet.main+xml"/>
      <Override PartName="/xl/styles.xml" ContentType="${xlsx}.styles+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${xlsx}.worksheet+xml"/></Types>`),
    "_rels/.rels": strToU8(`<Relationships xmlns="${pkg}/relationships">
      <Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<workbook xmlns="${ns}" xmlns:r="${rel}">
      <sheets><sheet name="Cadastros" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<Relationships xmlns="${pkg}/relationships">
      <Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/>
      <Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`),
    "xl/styles.xml": strToU8(`<styleSheet xmlns="${ns}">
      <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts>
      <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
      <fill><patternFill patternType="solid"><fgColor rgb="FF163550"/><bgColor indexed="64"/></patternFill></fill></fills>
      <borders count="1"><border/></borders>
      <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
      <cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
      <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>
      <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`),
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet xmlns="${ns}"><dimension ref="${range}"/>
      <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
      <cols>${columns}</cols><sheetData>${sheetRows}</sheetData><autoFilter ref="${range}"/></worksheet>`),
  });
  return new Blob([new Uint8Array(bytes)],{type:xlsx+".sheet"});
}

function csv(rows:string[][]) {
  const escape = (value:string) => {
    const safe = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'"+value : value;
    return '"'+safe.replace(/"/g,'""')+'"';
  };
  return new Blob(["\ufeff",rows.map(row=>row.map(escape).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"});
}

export function downloadContacts(contacts:AdminContact[],format:"xlsx"|"csv") {
  const rows = [header,...contacts.map(c=>[
    c.fullName ?? "", c.username, c.email, c.whatsapp ?? "", c.registered?"Sim":"Não",
    c.planet ?? "", c.coords ?? "", c.raceName ?? "", date(c.lastSeen), date(c.createdAt), date(c.registeredAt),
  ])];
  const file = format==="csv" ? csv(rows) : workbook(rows);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = "cadastros-galacticwar-"+new Date().toISOString().slice(0,10)+"."+format;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
