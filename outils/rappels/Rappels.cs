using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Windows.Data.Xml.Dom;
using Windows.UI.Notifications;

/// Les rappels d'Oh Hisse ! quand l'application est fermée. Aucun réseau, aucune décision ici :
/// il dort, et demande au moment voulu à backend\scripts\rappels.py ce qu'il faut montrer (mêmes règles et mêmes
/// textes que l'application). Il ne demande que si l'heure annoncée est passée ou si la base a changé.
/// Il montre une notification de Windows ou, si on l'a choisi dans les réglages, une petite fenêtre à lui.
/// Démarré par le raccourci du dossier Démarrage : le supprimer suffit à l'arrêter pour de bon.
/// Construit par l'application au moment de l'activation (app/core/programme_windows.py), avec le compilateur
/// C# fourni par Windows.
static class Rappels
{
    const string Etiquette = "rappel"; // une seule étiquette : une notification remplace la précédente
    const int Tour = 60 * 1000;

    static string nom = "OhHisse.Rappels"; // verrou, arrêt, et identité des notifications
    static string identite;
    static string racine = AppDomain.CurrentDomain.BaseDirectory;
    static string raccourci;
    static bool muet;
    static readonly ConcurrentQueue<string> clics = new ConcurrentQueue<string>();
    static readonly AutoResetEvent clic = new AutoResetEvent(false);

    static ToastNotification affichee; // gardée : c'est elle qui reçoit les clics
    static string cleAffichee;
    static Form fenetre;
    static bool enFenetre;
    static string chemin = "/";
    static string baseDeDonnees;
    static DateTime baseVue;
    static DateTime prochain = DateTime.MinValue;
    static DateTime derniere = DateTime.MinValue;

    static int Main(string[] args)
    {
        int tour = Tour, attente = 15 * 1000;
        for (int i = 0; i < args.Length; i++)
        {
            string suivant = i + 1 < args.Length ? args[i + 1] : "";
            if (args[i] == "--raccourci") { raccourci = suivant; i++; }
            // Pour les essais seulement :
            else if (args[i] == "--racine") { racine = suivant; i++; }
            else if (args[i] == "--nom") { nom = suivant; i++; }
            else if (args[i] == "--identite") { identite = suivant; i++; }
            else if (args[i] == "--tour") { tour = attente = int.Parse(suivant); i++; }
            else if (args[i] == "--muet") muet = true;
        }
        if (identite == null) identite = nom;

        bool premier;
        using (Mutex verrou = new Mutex(true, "Local\\" + nom, out premier))
        {
            if (!premier) return 0;
            using (EventWaitHandle arret = new EventWaitHandle(false, EventResetMode.ManualReset, "Local\\" + nom + ".Arret"))
            {
                // À l'ouverture de session, on laisse d'abord Windows démarrer.
                if (arret.WaitOne(attente)) return 0;
                WaitHandle[] signaux = new WaitHandle[] { arret, clic };
                while (raccourci == null || File.Exists(raccourci))
                {
                    try
                    {
                        string bouton;
                        if (clics.TryDequeue(out bouton)) Cliquer(bouton);
                        else if (FautDemander() && !Occupe()) Appliquer(Demander("voir"));
                    }
                    catch (Exception e)
                    {
                        Noter(e.Message);
                        prochain = DateTime.UtcNow.AddMinutes(30);
                        derniere = DateTime.UtcNow;
                    }
                    if (clics.IsEmpty && WaitHandle.WaitAny(signaux, tour) == 0) break;
                }
                Retirer();
            }
        }
        return 0;
    }

    /// Un tour ne coûte que deux lectures d'heure. Au réveil de l'ordinateur, l'heure est passée : on demande.
    static bool FautDemander()
    {
        DateTime maintenant = DateTime.UtcNow;
        // Quinze secondes de marge : si l'application est à l'écran, c'est elle qui montre le rappel.
        if (maintenant >= prochain.AddSeconds(15)) return true;
        if (maintenant < derniere || maintenant > derniere.AddHours(6)) return true; // l'horloge a changé
        return baseDeDonnees != null && File.GetLastWriteTimeUtc(baseDeDonnees) != baseVue;
    }

    static Dictionary<string, string> Demander(string question)
    {
        // L'heure d'avant la question : si la réponse a écrit dans la base, on redemandera une fois, pour rien.
        DateTime vue = baseDeDonnees == null ? DateTime.MinValue : File.GetLastWriteTimeUtc(baseDeDonnees);
        string backend = Path.Combine(racine, "backend");
        ProcessStartInfo info = new ProcessStartInfo(Path.Combine(backend, @".venv\Scripts\python.exe"),
            "scripts\\rappels.py " + question);
        info.WorkingDirectory = backend;
        info.UseShellExecute = false;
        info.CreateNoWindow = true;
        info.RedirectStandardOutput = true;
        info.RedirectStandardError = true;
        info.StandardOutputEncoding = Encoding.UTF8;
        info.StandardErrorEncoding = Encoding.UTF8;
        StringBuilder erreurs = new StringBuilder();
        Dictionary<string, string> reponse = new Dictionary<string, string>();
        using (Process p = Process.Start(info))
        {
            p.PriorityClass = ProcessPriorityClass.BelowNormal;
            p.ErrorDataReceived += (s, e) => { if (e.Data != null) erreurs.AppendLine(e.Data); };
            p.BeginErrorReadLine();
            string ligne;
            while ((ligne = p.StandardOutput.ReadLine()) != null)
            {
                int egal = ligne.IndexOf('=');
                if (egal > 0) reponse[ligne.Substring(0, egal)] = ligne.Substring(egal + 1);
            }
            p.WaitForExit();
            if (p.ExitCode != 0 || !reponse.ContainsKey("prochain"))
                throw new Exception("La lecture des rappels a échoué.\r\n" + erreurs);
        }
        derniere = DateTime.UtcNow;
        prochain = Instant(reponse["prochain"]).UtcDateTime;
        if (baseDeDonnees != reponse["base"])
        {
            baseDeDonnees = reponse["base"];
            vue = File.GetLastWriteTimeUtc(baseDeDonnees);
        }
        baseVue = vue;
        return reponse;
    }

    static DateTimeOffset Instant(string secondes)
    {
        return new DateTimeOffset(1970, 1, 1, 0, 0, 0, TimeSpan.Zero).AddSeconds(long.Parse(secondes));
    }

    static void Appliquer(Dictionary<string, string> reponse)
    {
        string xml;
        if (!reponse.TryGetValue("xml", out xml)) { Retirer(); Noter(null); return; }
        chemin = reponse["chemin"];
        bool signaler = reponse["signaler"] == "1";
        enFenetre = reponse["fenetre"] == "1";
        // Déjà là, et rien de neuf : on n'y touche pas (elle a pu être fermée exprès).
        if (!signaler && reponse["cle"] == cleAffichee) return;

        XmlDocument document = new XmlDocument();
        document.LoadXml(xml);
        if (enFenetre)
        {
            bool ouverte = fenetre != null;
            Retirer();
            // Fermée exprès : un texte qui change ne la rouvre pas, seul un nouveau rappel le fait.
            if (signaler || ouverte) MontrerFenetre(document, Instant(reponse["expire"]).UtcDateTime);
            cleAffichee = reponse["cle"];
            Noter(null);
            return;
        }
        FermerFenetre();
        if (muet)
        {
            XmlElement son = document.CreateElement("audio");
            son.SetAttribute("silent", "true");
            document.DocumentElement.AppendChild(son);
        }
        ToastNotification toast = new ToastNotification(document);
        toast.Tag = Etiquette;
        toast.SuppressPopup = !signaler; // le texte a changé, sans nouveau rappel : mise à jour discrète
        toast.ExpirationTime = Instant(reponse["expire"]); // jamais au-delà de la plage horaire
        toast.Activated += (envoyeur, objet) =>
        {
            ToastActivatedEventArgs a = objet as ToastActivatedEventArgs;
            clics.Enqueue(a == null || string.IsNullOrEmpty(a.Arguments) ? "ouvrir" : a.Arguments);
            clic.Set();
        };
        ToastNotifier notifieur = ToastNotificationManager.CreateToastNotifier(identite);
        notifieur.Show(toast);
        affichee = toast;
        cleAffichee = reponse["cle"];
        Noter(notifieur.Setting == NotificationSetting.Enabled ? null
            : "Windows bloque les notifications d'Oh Hisse ! (Paramètres > Système > Notifications).");
    }

    static void Cliquer(string bouton)
    {
        if (bouton == "ouvrir")
        {
            string application = Path.Combine(racine, "Oh Hisse.exe");
            if (File.Exists(application)) Process.Start(new ProcessStartInfo(application, chemin) { WorkingDirectory = racine });
            else Process.Start(new ProcessStartInfo(Path.Combine(racine, "lancer.bat")) { WorkingDirectory = racine });
            return;
        }
        Appliquer(Demander("reporter " + (bouton == "1h" || bouton == "soir" ? bouton : "30min")));
    }

    // --- La petite fenêtre ---

    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int etat);

    /// Session verrouillée, jeu, film ou présentation en plein écran : le rappel attend qu'on puisse le voir.
    static bool Occupe()
    {
        int etat;
        return SHQueryUserNotificationState(out etat) == 0 && etat < 5; // 5 : Windows accepte les notifications
    }

    /// N'apparaît jamais dans la barre des tâches et ne prend pas le clavier à ce qu'on est en train de faire.
    class Fenetre : Form
    {
        protected override bool ShowWithoutActivation { get { return true; } }
        protected override CreateParams CreateParams
        {
            get { CreateParams p = base.CreateParams; p.ExStyle |= 0x08000000 | 0x80 | 0x8; return p; }
        }
    }

    static void MontrerFenetre(XmlDocument document, DateTime expire)
    {
        List<string> textes = new List<string>();
        foreach (IXmlNode n in document.GetElementsByTagName("text")) textes.Add(n.InnerText);
        List<string[]> boutons = new List<string[]>();
        foreach (IXmlNode n in document.GetElementsByTagName("action"))
            boutons.Add(new string[] { ((XmlElement)n).GetAttribute("content"), ((XmlElement)n).GetAttribute("arguments") });
        ManualResetEvent prete = new ManualResetEvent(false);
        Thread fil = new Thread(() =>
        {
            SetProcessDPIAware();
            Form f = Dessiner(textes, boutons, expire);
            f.Shown += (s, e) => prete.Set();
            f.FormClosed += (s, e) => { if (fenetre == f) fenetre = null; };
            fenetre = f;
            Application.Run(f);
        });
        fil.SetApartmentState(ApartmentState.STA);
        fil.IsBackground = true;
        fil.Start();
        prete.WaitOne(5000);
    }

    static Form Dessiner(List<string> textes, List<string[]> boutons, DateTime expire)
    {
        Color fond = Color.FromArgb(20, 20, 24), creme = Color.FromArgb(239, 233, 221), doux = Color.FromArgb(172, 168, 160);
        Form f = new Fenetre();
        float e;
        using (Graphics g = f.CreateGraphics()) e = g.DpiX / 96f;
        int largeur = (int)(372 * e), marge = (int)(16 * e);
        f.FormBorderStyle = FormBorderStyle.None;
        f.StartPosition = FormStartPosition.Manual;
        f.ShowInTaskbar = false;
        f.BackColor = fond;
        f.Text = "Rappel d'Oh Hisse !";
        FlowLayoutPanel colonne = new FlowLayoutPanel();
        colonne.FlowDirection = FlowDirection.TopDown;
        colonne.WrapContents = false;
        colonne.AutoSize = true;
        colonne.Padding = new Padding(marge);
        for (int i = 0; i < textes.Count; i++)
        {
            Label l = new Label();
            l.AutoSize = true;
            l.UseMnemonic = false;
            l.MaximumSize = new Size(largeur - 2 * marge - (i == 0 ? (int)(22 * e) : 0), 0);
            l.Margin = new Padding(0, 0, 0, (int)(6 * e));
            l.ForeColor = i == 0 ? creme : doux;
            l.Font = new Font("Segoe UI", i == 0 ? 11.5f : 9.5f, i == 0 ? FontStyle.Bold : FontStyle.Regular);
            l.Text = textes[i];
            colonne.Controls.Add(l);
        }
        FlowLayoutPanel rangee = new FlowLayoutPanel();
        rangee.AutoSize = true;
        rangee.MaximumSize = new Size(largeur - 2 * marge, 0);
        rangee.Margin = new Padding(0, (int)(6 * e), 0, 0);
        foreach (string[] b in boutons)
        {
            string argument = b[1];
            bool principal = argument == "ouvrir";
            Button bouton = Bouton(b[0], principal ? creme : Color.FromArgb(40, 40, 46), principal ? fond : creme, e);
            bouton.Click += (s, a) => { f.Close(); clics.Enqueue(argument); clic.Set(); };
            rangee.Controls.Add(bouton);
        }
        colonne.Controls.Add(rangee);
        Button fermer = Bouton("×", fond, doux, e);
        fermer.AccessibleName = "Fermer";
        fermer.Click += (s, a) => f.Close();
        f.Controls.Add(fermer);
        f.Controls.Add(colonne);
        f.ClientSize = new Size(largeur, colonne.PreferredSize.Height);
        fermer.Location = new Point(largeur - fermer.PreferredSize.Width - (int)(4 * e), (int)(6 * e));
        Rectangle ecran = Screen.PrimaryScreen.WorkingArea;
        f.Location = new Point(ecran.Right - f.Width - marge, ecran.Bottom - f.Height - marge);
        // Jamais au-delà de la plage horaire.
        System.Windows.Forms.Timer fin = new System.Windows.Forms.Timer();
        fin.Interval = 30 * 1000;
        fin.Tick += (s, a) => { if (DateTime.UtcNow >= expire) f.Close(); };
        fin.Start();
        f.FormClosed += (s, a) => fin.Dispose();
        return f;
    }

    static Button Bouton(string texte, Color fond, Color encre, float e)
    {
        Button b = new Button();
        b.AutoSize = true;
        b.FlatStyle = FlatStyle.Flat;
        b.FlatAppearance.BorderSize = 0;
        b.BackColor = fond;
        b.ForeColor = encre;
        b.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
        b.Text = texte;
        b.TabStop = false;
        b.Margin = new Padding(0, 0, (int)(6 * e), (int)(4 * e));
        return b;
    }

    static void FermerFenetre()
    {
        Form f = fenetre;
        if (f == null) return;
        fenetre = null;
        try { f.BeginInvoke((Action)f.Close); }
        catch (InvalidOperationException) { } // déjà fermée
    }

    static void Retirer()
    {
        cleAffichee = null;
        FermerFenetre();
        if (affichee == null) return;
        affichee = null;
        try { ToastNotificationManager.History.Remove(Etiquette, "", identite); }
        catch (Exception) { } // déjà partie
    }

    /// La dernière erreur, montrée dans les réglages de l'application. `null` : tout va bien.
    static void Noter(string probleme)
    {
        try
        {
            string journal = Path.Combine(racine, "journal-rappels.txt");
            if (probleme != null) File.WriteAllText(journal, DateTime.Now.ToString("dd/MM/yyyy HH:mm") + " : " + probleme, Encoding.UTF8);
            else if (File.Exists(journal)) File.Delete(journal);
        }
        catch (Exception) { }
    }
}
