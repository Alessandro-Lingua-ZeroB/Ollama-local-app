// Main navigation and library labels. Advanced dialogs remain in Italian.
export const menuLangs=['it','en','es','fr','de','pt','ca','ja','zh','tr'];
const labels=[
 {it:'Tutte le attività',en:'All tasks',es:'Todas las actividades',fr:'Toutes les activités',de:'Alle Aktivitäten',pt:'Todas as atividades',ca:'Totes les activitats',ja:'すべてのアクティビティ',zh:'所有活动',tr:'Tüm etkinlikler'},
 {it:'Comandi',en:'Commands',es:'Comandos',fr:'Commandes',de:'Befehle',pt:'Comandos',ca:'Comandes',ja:'コマンド',zh:'命令',tr:'Komutlar'},
 {it:'Installato',en:'Installed locally',es:'Instalado',fr:'Installé localement',de:'Lokal installiert',pt:'Instalado localmente',ca:'Instal·lat localment',ja:'ローカルにインストール済み',zh:'本地已安装',tr:'Yerel olarak yüklendi'},
 {it:'Conversazione',en:'Conversation',es:'Conversación',fr:'Conversation',de:'Konversation',pt:'Conversa',ca:'Conversa',ja:'会話',zh:'对话',tr:'Sohbet'},
 {it:'Codice',en:'Code',es:'Código',fr:'Code',de:'Code',pt:'Código',ca:'Codi',ja:'コード',zh:'代码',tr:'Kod'},
 {it:'Immagini',en:'Images',es:'Imágenes',fr:'Images',de:'Bilder',pt:'Imagens',ca:'Imatges',ja:'画像',zh:'图像',tr:'Görseller'},
 {it:'Ragionamento',en:'Reasoning',es:'Razonamiento',fr:'Raisonnement',de:'Reasoning',pt:'Raciocínio',ca:'Raonament',ja:'推論',zh:'推理',tr:'Akıl yürütme'},
 {it:'Traduzione',en:'Translation',es:'Traducción',fr:'Traduction',de:'Übersetzung',pt:'Tradução',ca:'Traducció',ja:'翻訳',zh:'翻译',tr:'Çeviri'},
 {it:'Ricerca nei testi',en:'Text search',es:'Búsqueda en textos',fr:'Recherche dans les textes',de:'Textsuche',pt:'Pesquisa em textos',ca:'Cerca en textos',ja:'テキスト検索',zh:'文本搜索',tr:'Metin arama'},
 {it:'Azzera',en:'Clear',es:'Restablecer',fr:'Effacer',de:'Zurücksetzen',pt:'Limpar',ca:'Restableix',ja:'クリア',zh:'清除',tr:'Temizle'},
 {it:'Ordina',en:'Sort',es:'Ordenar',fr:'Trier',de:'Sortieren',pt:'Ordenar',ca:'Ordena',ja:'並べ替え',zh:'排序',tr:'Sırala'},
 {it:'Ultimo uso',en:'Last used',es:'Último uso',fr:'Dernière utilisation',de:'Zuletzt verwendet',pt:'Último uso',ca:'Últim ús',ja:'最近使用',zh:'最近使用',tr:'Son kullanım'},
 {it:'Nome A-Z',en:'Name A-Z',es:'Nombre A-Z',fr:'Nom A-Z',de:'Name A-Z',pt:'Nome A-Z',ca:'Nom A-Z',ja:'名前 A-Z',zh:'名称 A-Z',tr:'Ad A-Z'},
 {it:'Più piccoli',en:'Smallest',es:'Menor tamaño',fr:'Plus petits',de:'Kleinste',pt:'Menores',ca:'Més petits',ja:'小さい順',zh:'最小',tr:'En küçük'},
 {it:'Più grandi',en:'Largest',es:'Mayor tamaño',fr:'Plus grands',de:'Größte',pt:'Maiores',ca:'Més grans',ja:'大きい順',zh:'最大',tr:'En büyük'},
 {it:'Inizio',en:'Home',es:'Inicio',fr:'Accueil',de:'Start',pt:'Início',ca:'Inici',ja:'ホーム',zh:'首页',tr:'Ana sayfa'},
 {it:'Nuova chat',en:'New chat',es:'Nuevo chat',fr:'Nouvelle discussion',de:'Neuer Chat',pt:'Novo chat',ca:'Xat nou',ja:'新しいチャット',zh:'新建对话',tr:'Yeni sohbet'},
 {it:'Modelli',en:'Models',es:'Modelos',fr:'Modèles',de:'Modelle',pt:'Modelos',ca:'Models',ja:'モデル',zh:'模型',tr:'Modeller'},
 {it:'Preferiti',en:'Favorites',es:'Favoritos',fr:'Favoris',de:'Favoriten',pt:'Favoritos',ca:'Preferits',ja:'お気に入り',zh:'收藏',tr:'Favoriler'},
 {it:'In memoria',en:'Loaded',es:'En memoria',fr:'Chargés',de:'Geladen',pt:'Em memória',ca:'En memòria',ja:'読み込み済み',zh:'已加载',tr:'Bellekte'},
 {it:'Assistenti',en:'Assistants',es:'Asistentes',fr:'Assistants',de:'Assistenten',pt:'Assistentes',ca:'Assistents',ja:'アシスタント',zh:'助手',tr:'Asistanlar'},
 {it:'Progetti',en:'Projects',es:'Proyectos',fr:'Projets',de:'Projekte',pt:'Projetos',ca:'Projectes',ja:'プロジェクト',zh:'项目',tr:'Projeler'},
 {it:'Strumenti',en:'Tools',es:'Herramientas',fr:'Outils',de:'Werkzeuge',pt:'Ferramentas',ca:'Eines',ja:'ツール',zh:'工具',tr:'Araçlar'},
 {it:'Conversazioni',en:'Chats',es:'Conversaciones',fr:'Discussions',de:'Chats',pt:'Conversas',ca:'Converses',ja:'会話',zh:'对话',tr:'Sohbetler'},
 {it:'Impostazioni',en:'Settings',es:'Ajustes',fr:'Paramètres',de:'Einstellungen',pt:'Configurações',ca:'Configuració',ja:'設定',zh:'设置',tr:'Ayarlar'},
 {it:'Archivio e backup',en:'Storage & backups',es:'Datos y copias',fr:'Stockage et sauvegardes',de:'Speicher & Backups',pt:'Armazenamento e backups',ca:'Emmagatzematge i còpies',ja:'ストレージとバックアップ',zh:'存储与备份',tr:'Depolama ve yedekler'},
 {it:'Solo locale',en:'Local only',es:'Solo local',fr:'Local uniquement',de:'Nur lokal',pt:'Apenas local',ca:'Només local',ja:'ローカルのみ',zh:'仅本地',tr:'Yalnızca yerel'},
 {it:'Nessun download automatico',en:'No automatic downloads',es:'Sin descargas automáticas',fr:'Aucun téléchargement automatique',de:'Keine automatischen Downloads',pt:'Sem downloads automáticos',ca:'Sense descàrregues automàtiques',ja:'自動ダウンロードなし',zh:'无自动下载',tr:'Otomatik indirme yok'},
 {it:'Area di lavoro',en:'Workspace',es:'Espacio de trabajo',fr:'Espace de travail',de:'Arbeitsbereich',pt:'Área de trabalho',ca:'Àrea de treball',ja:'ワークスペース',zh:'工作区',tr:'Çalışma alanı'},
 {it:'Libreria modelli',en:'Model library',es:'Biblioteca de modelos',fr:'Bibliothèque de modèles',de:'Modellbibliothek',pt:'Biblioteca de modelos',ca:'Biblioteca de models',ja:'モデルライブラリ',zh:'模型库',tr:'Model kütüphanesi'},
 {it:'Tutti',en:'All',es:'Todos',fr:'Tous',de:'Alle',pt:'Todos',ca:'Tots',ja:'すべて',zh:'全部',tr:'Tümü'},
 {it:'Installati',en:'Installed',es:'Instalados',fr:'Installés',de:'Installiert',pt:'Instalados',ca:'Instal·lats',ja:'インストール済み',zh:'已安装',tr:'Yüklü'},
 {it:'Da installare',en:'Not installed',es:'Sin instalar',fr:'Non installés',de:'Nicht installiert',pt:'Não instalados',ca:'No instal·lats',ja:'未インストール',zh:'未安装',tr:'Yüklü değil'},
 {it:'Apri chat',en:'Open chat',es:'Abrir chat',fr:'Ouvrir la discussion',de:'Chat öffnen',pt:'Abrir chat',ca:'Obre el xat',ja:'チャットを開く',zh:'打开对话',tr:'Sohbeti aç'},
 {it:'Copia comando',en:'Copy command',es:'Copiar comando',fr:'Copier la commande',de:'Befehl kopieren',pt:'Copiar comando',ca:'Copia la comanda',ja:'コマンドをコピー',zh:'复制命令',tr:'Komutu kopyala'},
 {it:'Tutte le chat',en:'All chats',es:'Todos los chats',fr:'Toutes les discussions',de:'Alle Chats',pt:'Todos os chats',ca:'Tots els xats',ja:'すべてのチャット',zh:'所有对话',tr:'Tüm sohbetler'},
 {it:'Cestino',en:'Trash',es:'Papelera',fr:'Corbeille',de:'Papierkorb',pt:'Lixeira',ca:'Paperera',ja:'ゴミ箱',zh:'回收站',tr:'Çöp kutusu'},
 {it:'Preferite',en:'Favorites',es:'Favoritas',fr:'Favorites',de:'Favoriten',pt:'Favoritas',ca:'Preferides',ja:'お気に入り',zh:'收藏',tr:'Favoriler'},
 {it:'Archiviate',en:'Archived',es:'Archivadas',fr:'Archivées',de:'Archiviert',pt:'Arquivadas',ca:'Arxivades',ja:'アーカイブ済み',zh:'已归档',tr:'Arşivlenmiş'},
 {it:'Segnalibri',en:'Bookmarks',es:'Marcadores',fr:'Signets',de:'Lesezeichen',pt:'Marcadores',ca:'Marcadors',ja:'ブックマーク',zh:'书签',tr:'Yer imleri'},
 {it:'Chiudi',en:'Close',es:'Cerrar',fr:'Fermer',de:'Schließen',pt:'Fechar',ca:'Tanca',ja:'閉じる',zh:'关闭',tr:'Kapat'},
 {it:'Oggi',en:'Today',es:'Hoy',fr:"Aujourd'hui",de:'Heute',pt:'Hoje',ca:'Avui',ja:'今日',zh:'今天',tr:'Bugün'},
 {it:'Ieri',en:'Yesterday',es:'Ayer',fr:'Hier',de:'Gestern',pt:'Ontem',ca:'Ahir',ja:'昨日',zh:'昨天',tr:'Dün'},
 {it:'Chat',en:'Chat',es:'Chat',fr:'Chat',de:'Chat',pt:'Chat',ca:'Xat',ja:'チャット',zh:'对话',tr:'Sohbet'},
 {it:'Ollama connesso',en:'Ollama connected',es:'Ollama conectado',fr:'Ollama connecté',de:'Ollama verbunden',pt:'Ollama conectado',ca:'Ollama connectat',ja:'Ollama 接続済み',zh:'Ollama 已连接',tr:'Ollama bağlı'},
 {it:'Workspace Dev',en:'Dev Workspace',es:'Espacio de desarrollo',fr:'Espace de développement',de:'Entwicklungs-Workspace',pt:'Espaço de desenvolvimento',ca:'Espai de desenvolupament',ja:'開発ワークスペース',zh:'开发工作区',tr:'Geliştirme alanı'},
 {it:'Cerca modello o attività…',en:'Search models or tasks…',es:'Buscar modelos o tareas…',fr:'Rechercher un modèle ou une tâche…',de:'Modelle oder Aufgaben suchen…',pt:'Pesquisar modelos ou tarefas…',ca:'Cerca models o tasques…',ja:'モデルやタスクを検索…',zh:'搜索模型或任务…',tr:'Model veya görev ara…'}
];
const norm=s=>String(s??'').replace(/[\u2013\u2014]/g,'-').trim();
const index=new Map();
for(const row of labels)for(const value of Object.values(row))if(!index.has(norm(value)))index.set(norm(value),row);
export function translateText(lang,text){
  const clean=norm(text),row=index.get(clean);
  if(!row)return text;
  return row[lang]??row.en??row.it;
}
