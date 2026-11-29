$path = 'src/components/admin/PersonnelModule.tsx'
$text = Get-Content -Raw -Encoding UTF8 $path
$needle = "      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>`r`n        <div style={{ minWidth: 220 }}>`r`n          <FilterSelect label={t.statusFilter} value={statusFilter} onChange={(value) => setStatusFilter(value as 'all' | 'active' | 'inactive')} placeholder=`"`" options={[{ value: 'all', label: t.allStatusesFilter }, { value: 'active', label: t.active }, { value: 'inactive', label: t.inactive }]} />`r`n        </div>`r`n      </div>`r`n"
$lf = "      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>" + "`n"
if ($text.Contains($needle)) { $text = $text.Replace($needle, '', 1) }
elseif ($text.Contains($lf)) {
  $idx = $text.IndexOf($lf)
  $start = $text.LastIndexOf("`n", $idx)
  $endIdx = $text.IndexOf("      {visibleTeam.length", $idx)
  if ($idx -ge 0 -and $endIdx -gt $idx) { $text = $text.Remove($idx, $endIdx - $idx) }
}
Set-Content -Encoding UTF8 $path $text
