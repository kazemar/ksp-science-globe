// Exporte l'état de la science de KSP 1.12.5 en JSON, à chaque gain de science et à chaque sauvegarde.
// Lecture seule : aucune donnée de la partie n'est modifiée.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;
using UnityEngine;

namespace KspScienceExport
{
    [KSPAddon(KSPAddon.Startup.MainMenu, true)]
    public class Exporter : MonoBehaviour
    {
        private const string Tag = "[KspScienceExport] ";
        private bool dirty;
        private float nextWrite;

        // Documents/KSP-Science : un navigateur a le droit d'y lire, contrairement à Program Files.
        private static string Folder
        {
            get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "KSP-Science"); }
        }

        public void Start()
        {
            DontDestroyOnLoad(this);
            GameEvents.OnScienceRecieved.Add(OnScience); // l'orthographe est celle de l'API
            GameEvents.onGameStateSaved.Add(OnSaved);
        }

        public void OnDestroy()
        {
            GameEvents.OnScienceRecieved.Remove(OnScience);
            GameEvents.onGameStateSaved.Remove(OnSaved);
        }

        private void OnScience(float amount, ScienceSubject subject, ProtoVessel vessel, bool reverse) { dirty = true; }
        private void OnSaved(Game game) { dirty = true; }

        public void Update()
        {
            // Alt + F9 : exporte aussi les cartes de biomes réellement chargées (utile avec un pack de planètes).
            if (Input.GetKey(KeyCode.LeftAlt) && Input.GetKeyDown(KeyCode.F9)) Guard(ExportBiomes);
            if (!dirty || Time.realtimeSinceStartup < nextWrite) return;
            if (HighLogic.CurrentGame == null || ResearchAndDevelopment.Instance == null) return;
            dirty = false;
            nextWrite = Time.realtimeSinceStartup + 2f; // regroupe les gains reçus en rafale
            Guard(ExportScience);
        }

        private static void Guard(Action action)
        {
            try { action(); }
            catch (Exception e) { Debug.LogError(Tag + e); }
        }

        private static void ExportScience()
        {
            var json = new StringBuilder("{\"format\":\"ksp-science-export\",\"version\":1,\"save\":");
            json.Append(Text(HighLogic.SaveFolder)).Append(",\"ut\":").Append(Number(Planetarium.GetUniversalTime()));
            json.Append(",\"subjects\":[");
            var separator = "";
            foreach (var s in ResearchAndDevelopment.GetSubjects() ?? new List<ScienceSubject>())
            {
                json.Append(separator).Append("{\"id\":").Append(Text(s.id))
                    .Append(",\"sci\":").Append(Number(s.science))
                    .Append(",\"cap\":").Append(Number(s.scienceCap))
                    .Append(",\"mult\":").Append(Number(s.subjectValue)).Append('}');
                separator = ",\n";
            }
            json.Append("],\"experiments\":[");
            separator = "";
            foreach (var id in ResearchAndDevelopment.GetExperimentIDs())
            {
                var e = ResearchAndDevelopment.GetExperiment(id);
                if (e == null) continue;
                json.Append(separator).Append("{\"id\":").Append(Text(e.id))
                    .Append(",\"title\":").Append(Text(e.experimentTitle))
                    .Append(",\"scienceCap\":").Append(Number(e.scienceCap))
                    .Append(",\"situationMask\":").Append(e.situationMask)
                    .Append(",\"biomeMask\":").Append(e.biomeMask)
                    .Append(",\"requireAtmosphere\":").Append(e.requireAtmosphere ? "true" : "false")
                    .Append(",\"requireNoAtmosphere\":").Append(e.requireNoAtmosphere ? "true" : "false").Append('}');
                separator = ",\n";
            }
            json.Append("]}");
            Write(HighLogic.SaveFolder + ".json", Encoding.UTF8.GetBytes(json.ToString()));
        }

        private static void ExportBiomes()
        {
            foreach (var body in FlightGlobals.Bodies)
            {
                if (body.BiomeMap == null) continue;
                var texture = body.BiomeMap.CompileToTexture();
                Write(Path.Combine("biomes", body.bodyName + ".png"), texture.EncodeToPNG());
                Destroy(texture);
                var json = new StringBuilder("[");
                var separator = "";
                foreach (var a in body.BiomeMap.Attributes)
                {
                    Color32 c = a.mapColor;
                    json.Append(separator).Append("{\"name\":").Append(Text(a.name))
                        .Append(",\"display\":").Append(Text(a.displayname))
                        .Append(",\"color\":[").Append(c.r).Append(',').Append(c.g).Append(',').Append(c.b).Append("]}");
                    separator = ",\n";
                }
                Write(Path.Combine("biomes", body.bodyName + ".json"), Encoding.UTF8.GetBytes(json.Append(']').ToString()));
            }
            Debug.Log(Tag + "cartes de biomes exportées dans " + Folder);
        }

        // Écriture en deux temps : l'application ne lit jamais un fichier à moitié écrit.
        private static void Write(string name, byte[] content)
        {
            var path = Path.Combine(Folder, name);
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            var temp = path + ".tmp";
            File.WriteAllBytes(temp, content);
            if (File.Exists(path)) File.Replace(temp, path, null);
            else File.Move(temp, path);
        }

        private static string Number(double value)
        {
            return double.IsNaN(value) || double.IsInfinity(value) ? "0" : value.ToString("0.#####", CultureInfo.InvariantCulture);
        }

        private static string Text(string value)
        {
            var sb = new StringBuilder("\"");
            foreach (var c in value ?? "")
            {
                if (c == '"' || c == '\\') sb.Append('\\').Append(c);
                else if (c < ' ') sb.Append("\\u").Append(((int)c).ToString("x4"));
                else sb.Append(c);
            }
            return sb.Append('"').ToString();
        }
    }
}
