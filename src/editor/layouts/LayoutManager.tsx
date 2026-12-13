
import type {
  LayoutBase,
  LayoutData,
  TabBase,
  TabData,
} from "rc-dock";

import type { BaseWindow } from "../windows/BaseWindow";
import { ExplorerWindow } from "../windows/ExplorerWindow";
import { PropertiesWindow } from "../windows/PropertiesWindow";
import { SceneWindow } from "../windows/SceneWindow";
import { CodeWindow } from "../windows";

const STORAGE_KEY = "ce-app-layout";

// --------------------------------------------------
// Layout definitions
// --------------------------------------------------

type WindowKey =
  | "scene"
  | "explorer"
  | "properties"
  | "codeEditor";

type LayoutDefinition =
  | {
      window: WindowKey;
      size: number;
    }
  | {
      direction: "horizontal" | "vertical";
      size?: number;
      children: LayoutDefinition[];
    };

// --------------------------------------------------
// Default layout
// --------------------------------------------------

const DEFAULT_LAYOUT: LayoutDefinition = {
  direction: "horizontal",
  children: [
    {
      window: "scene",
      size: 760,
    },
    {
      direction: "vertical",
      size: 340,
      children: [
        {
          window: "explorer",
          size: 460,
        },
        {
          window: "properties",
          size: 320,
        },
        {
          window: "codeEditor",
          size: 320,
        },
      ],
    },
  ],
};

// --------------------------------------------------
// Layout manager
// --------------------------------------------------

export class LayoutManager {
  private readonly scene: SceneWindow;
  private readonly explorer: ExplorerWindow;
  private readonly properties: PropertiesWindow;
  private readonly codeEditor: CodeWindow;

  private readonly windows: Record<WindowKey, BaseWindow>;

  private readonly windowMap: Map<string, BaseWindow>;

  public constructor(sceneTitle = "Scene") {
    this.scene = new SceneWindow(sceneTitle);
    this.explorer = new ExplorerWindow();
    this.properties = new PropertiesWindow();
    this.codeEditor = new CodeWindow();

    this.windows = {
      scene: this.scene,
      explorer: this.explorer,
      properties: this.properties,
      codeEditor: this.codeEditor,
    };

    this.windowMap = new Map(
      Object.values(this.windows).map((window) => [
        window.id,
        window,
      ])
    );
  }

  // ------------------------------------------------
  // Public API
  // ------------------------------------------------

  /**
   * Rebuild a tab's React content from its stored ID.
   */
  public LoadTab = (tab: TabBase): TabData => {
    const window = this.windowMap.get(tab.id ?? "");

    if (!window) {
      return {
        ...tab,
        id: tab.id ?? "unknown",
        title: "Unknown",
        content: (
          <div className="ce-empty">
            This window is no longer available.
          </div>
        ),
        closable: true,
      };
    }

    return {
      ...tab,
      ...window.GetTab(),
    };
  };

  /**
   * Persist tab identity, never React content.
   */
  public SaveTab = (tab: TabData): TabBase => ({
    id: tab.id,
  });

  /**
   * Load a saved layout or fall back to the default.
   */
  public LoadLayout(): LayoutData {
    const saved = this.LoadSavedLayout();

    if (saved) {
      const restored = this.RestoreWindowContent(saved);

      if (restored) {
        return restored;
      }
    }

    this.ClearLayout();

    return this.LoadDefaultLayout();
  }

  /**
   * Build the default layout.
   */
  public LoadDefaultLayout(): LayoutData {
    return {
      dockbox: this.BuildLayout(DEFAULT_LAYOUT),
    };
  }

  /**
   * Save an rc-dock layout.
   */
  public SaveLayout(layout: LayoutBase): void {
    try {
      const serialized = JSON.stringify(
        layout,
        (key, value) => {
          if (
            key === "content" ||
            typeof value === "function"
          ) {
            return undefined;
          }

          return value;
        }
      );

      localStorage.setItem(STORAGE_KEY, serialized);
    } catch (error) {
      console.error(
        "Failed to save editor layout:",
        error
      );
    }
  }

  /**
   * Remove the saved layout.
   */
  public ClearLayout(): void {
    localStorage.removeItem(STORAGE_KEY);
  }

  // ------------------------------------------------
  // Layout builder
  // ------------------------------------------------

  /**
   * Convert a declarative definition into rc-dock format.
   */
  private BuildLayout(
    definition: LayoutDefinition
  ): any {
    if ("window" in definition) {
      const window = this.windows[definition.window];

      return {
        size: definition.size,
        tabs: [window.GetTab()],
      };
    }

    return {
      mode: definition.direction,
      ...(definition.size !== undefined
        ? { size: definition.size }
        : {}),
      children: definition.children.map(
        (child) => this.BuildLayout(child)
      ),
    };
  }

  // ------------------------------------------------
  // Persistence
  // ------------------------------------------------

  /**
   * Read and parse the saved layout.
   */
  private LoadSavedLayout(): LayoutData | null {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);

      if (!saved) {
        return null;
      }

      const layout = JSON.parse(saved) as LayoutData;

      if (!layout?.dockbox) {
        return null;
      }

      return layout;
    } catch (error) {
      console.error(
        "Failed to load editor layout:",
        error
      );

      return null;
    }
  }

  // ------------------------------------------------
  // Restoration
  // ------------------------------------------------

  /**
   * Rebuild React content from window IDs.
   *
   * Unknown IDs and duplicate windows are discarded.
   * Every registered window must be restored.
   */
  private RestoreWindowContent(
    layout: LayoutData
  ): LayoutData | null {
    const seen = new Set<string>();

    const restoreNode = (node: any): any => {
      if (Array.isArray(node?.tabs)) {
        const tabs: TabData[] = [];

        for (const tab of node.tabs) {
          const window = this.windowMap.get(
            tab?.id ?? ""
          );

          if (!window || seen.has(window.id)) {
            continue;
          }

          seen.add(window.id);
          tabs.push(window.GetTab());
        }

        if (tabs.length === 0) {
          return null;
        }

        return {
          ...node,
          tabs,
          activeId: tabs.some(
            (tab) => tab.id === node.activeId
          )
            ? node.activeId
            : tabs[0].id,
        };
      }

      if (Array.isArray(node?.children)) {
        const children = node.children
          .map(restoreNode)
          .filter((child: any) => child !== null);

        if (children.length === 0) {
          return null;
        }

        return {
          ...node,
          children,
        };
      }

      return null;
    };

    const dockbox = restoreNode(layout.dockbox);

    if (
      !dockbox ||
      seen.size !== this.windowMap.size
    ) {
      return null;
    }

    return {
      ...layout,
      dockbox,
    };
  }
}
