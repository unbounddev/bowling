import "./styles.css";
import { Engine, Scene, HemisphericLight, Vector3, Curve3, FreeCamera, UniversalCamera, LoadAssetContainerAsync, Mesh, MeshBuilder, PhysicsViewer, HavokPlugin, PhysicsAggregate, PhysicsShapeType, PhysicsShapeSphere, PhysicsShapeConvexHull, TransformNode } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import HavokPhysics from "@babylonjs/havok";

const METER_TO_INCH = 100/2.54;
const inchesToMeters = (inches) => inches * 0.0254;
const poundsToKilograms = (pounds) => pounds * 0.45359237;
const rad = (deg) => deg * (Math.PI/180);
const xTranslation = (distance, angle) => inchesToMeters(distance) * Math.cos(rad(angle));
const zTranslation = (distance, angle) => inchesToMeters(distance) * Math.sin(rad(angle)); 
const GUTTER_WIDTH = inchesToMeters(9.25);
const GUTTER_DEPTH = inchesToMeters(1.875);
const GUTTER_OFFSET = inchesToMeters(0.5);
const TOTAL_LANE_LENGTH = 19.16;
const LANE_WIDTH = inchesToMeters(41.5);
const LANE_LENGTH = inchesToMeters(60*12);
const PIN_DECK_LENGTH = TOTAL_LANE_LENGTH - LANE_LENGTH;
const APPROACH_LENGTH = inchesToMeters(15*12);
const LANE_DEPTH = GUTTER_DEPTH + GUTTER_OFFSET;
// pin adjacent distance 12in at 60 degrees
// angled distance to translation
// x => distance * cos(angle)
// y => distance * sin(angle)

const canvas = document.getElementById("renderCanvas");
/** @type {Engine} */
const engine = new Engine(canvas, true);

const havokInstance = await HavokPhysics();
const havokPlugin = new HavokPlugin(true, havokInstance);

async function loadModel(scene, modelName){
  const container = await LoadAssetContainerAsync(`/assets/models/${modelName}`, scene); 

  return container;
}

class BowlingScene extends Scene {
  constructor(...params){
    super(...params);

  }

  async create(){
    /** @type {Record<string, AssetContainer>} */
    this.models = {};
    /** @type {Record<string, Mesh[]>} */
    this.gameObjects = {};
    this.gameObjects.pins = [];
    const light = new HemisphericLight("light", new Vector3(1, 1, 0), this);
    const camera = new UniversalCamera("camera", new Vector3(0, 1, -(TOTAL_LANE_LENGTH+APPROACH_LENGTH+2)), this);
    camera.setTarget(Vector3.Zero());

    this.enablePhysics(new Vector3(0, -9.81, 0), havokPlugin);
    this.physicsViewer = new PhysicsViewer(this);

    this.models.pin = await loadModel(this, "pin.glb");
    this.models.ball = await loadModel(this, "ball.glb");
    this.createPins(); 
    this.createLane();
    this.createGutters();
    this.gameObjects.ball = [this.models.ball.instantiateModelsToScene(n => n).rootNodes[0].getChildren()[0]];
    this.gameObjects.ball[0].position = new Vector3(0, 1, -(TOTAL_LANE_LENGTH+APPROACH_LENGTH-1));
    const ball = this.gameObjects.ball[0];
    const ballBoundingInfo = ball.getChildren()[0].getBoundingInfo();
    const ballSize = ballBoundingInfo.maximum.subtract(ballBoundingInfo.minimum);
    const ballAggregate = new PhysicsAggregate(
      ball,
      new PhysicsShapeSphere(new Vector3(0, 0, 0),ballSize.x/2, this),
      { mass: poundsToKilograms(15) },
      this
    );
    this.physicsViewer.showBody(ballAggregate.body)
    return this;
  }

  createLane(){
    const lane = MeshBuilder.CreateBox("lane", {
      width: LANE_WIDTH,
      height: LANE_DEPTH,
      depth: LANE_LENGTH
    }, this);
    lane.position = new Vector3(0, -(LANE_DEPTH/2), -(LANE_LENGTH/2));
    const laneAggregate = new PhysicsAggregate(
      lane,
      PhysicsShapeType.BOX,
      { mass: 0 },
      this
    );
    const pinDeck = MeshBuilder.CreateBox("pin_deck", {
      width: LANE_WIDTH,
      height: LANE_DEPTH,
      depth: PIN_DECK_LENGTH
    }, this);
    pinDeck.position = new Vector3(0, -(LANE_DEPTH/2), PIN_DECK_LENGTH/2);
    const pinDeckAggregate = new PhysicsAggregate(
      pinDeck,
      PhysicsShapeType.BOX,
      { mass: 0 },
      this
    );
    const approach = MeshBuilder.CreateBox("approach", {
      height: LANE_DEPTH,
      width: LANE_WIDTH + (GUTTER_WIDTH*2),
      depth: APPROACH_LENGTH
    }, this);
    approach.position = new Vector3(0, -(LANE_DEPTH/2), -((APPROACH_LENGTH/2)+LANE_LENGTH));
    const approachAggregate = new PhysicsAggregate(
      approach,
      PhysicsShapeType.BOX,
      { mass: 0 },
      this
    );
    return { lane, pinDeck, approach };
  }

  createGutters(){
    const curvePoints = [
      new Vector3(-(GUTTER_WIDTH/2), GUTTER_DEPTH/2, 0),
      new Vector3(0, -(GUTTER_DEPTH/2), 0),
      new Vector3(GUTTER_WIDTH/2, GUTTER_DEPTH/2, 0),
    ];
    const curve = Curve3.ArcThru3Points(...curvePoints, 32, false, false);
    const points = curve.getPoints();
    const profile = [
      ...points,
      new Vector3(points.at(-1).x, -points.at(-1).y, 0),
      new Vector3(points[0].x, -points[0].y, 0),
      points[0]
    ];
    
    const gutter = MeshBuilder.ExtrudeShape("gutter", {
      shape: profile,
      path: [new Vector3(0, 0, -(TOTAL_LANE_LENGTH/2)), new Vector3(0, 0, TOTAL_LANE_LENGTH/2)],
      // cap: Mesh.CAP_ALL,
      sideOrientation: Mesh.DOUBLESIDE
    }, this);
    gutter.position = new Vector3(LANE_WIDTH/2+GUTTER_WIDTH/2, -(GUTTER_DEPTH/2)-GUTTER_OFFSET, -(TOTAL_LANE_LENGTH/2)+(PIN_DECK_LENGTH));
    const gutterAggregate = new PhysicsAggregate(
      gutter,
      PhysicsShapeType.MESH,
      { mass: 0 },
      this
    );
    const gutter2 = gutter.createInstance("gutter2");
    gutter2.position = new Vector3(-(LANE_WIDTH/2+GUTTER_WIDTH/2), -(GUTTER_DEPTH/2)-GUTTER_OFFSET, -(TOTAL_LANE_LENGTH/2)+(PIN_DECK_LENGTH));
    const gutter2Aggregate = new PhysicsAggregate(
      gutter2,
      PhysicsShapeType.MESH,
      { mass: 0 },
      this
    );
    return { gutter, gutter2 };
  }

  createPins(){
    /** @type {TransformNode[]} */
    const pins = [];
    const startingLocation = Vector3.Zero();
    const pinLocations = [
      Vector3.Zero(), 
      new Vector3(xTranslation(12, 120),0,zTranslation(12, 120)),
      new Vector3(xTranslation(12, 60),0,zTranslation(12, 60)),
      new Vector3(xTranslation(12, 120),0,zTranslation(12, 120)),
      new Vector3(xTranslation(12, 60),0,zTranslation(12, 60)),
      new Vector3(xTranslation(12, 60),0,zTranslation(12, 60)),
      new Vector3(xTranslation(12, 120),0,zTranslation(12, 120)),
      new Vector3(xTranslation(12, 60),0,zTranslation(12, 60)),
      new Vector3(xTranslation(12, 60),0,zTranslation(12, 60)),
      new Vector3(xTranslation(12, 60),0,zTranslation(12, 60)),
    ];
    const pin = this.models.pin;
    /** @type {TransformNode} **/
    const pin1 = pin.instantiateModelsToScene(n => n).rootNodes[0].getChildren()[0];
    pin1.position = startingLocation.add(pinLocations[0]);
    pins.push(pin1);
    const pin2 = pin.instantiateModelsToScene(n => n).rootNodes[0].getChildren()[0];
    pin2.position = pin1.position.add(pinLocations[1]);
    pins.push(pin2);
    const pin3 = pin.instantiateModelsToScene(n => n).rootNodes[0].getChildren()[0];
    pin3.position = pin1.position.add(pinLocations[2]);
    pins.push(pin3);
    const pin4 = pin.instantiateModelsToScene(n => n).rootNodes[0].getChildren()[0];
    pin4.position = pin2.position.add(pinLocations[3]);
    pins.push(pin4);
    const pin5 = pin.instantiateModelsToScene(n => n).rootNodes[0].getChildren()[0];
    pin5.position = pin2.position.add(pinLocations[4]);
    pins.push(pin5);
    const pin6 = pin.instantiateModelsToScene(n => n).rootNodes[0].getChildren()[0];
    pin6.position = pin3.position.add(pinLocations[5]);
    pins.push(pin6);
    const pin7 = pin.instantiateModelsToScene(n => n).rootNodes[0].getChildren()[0];
    pin7.position = pin4.position.add(pinLocations[6]);
    pins.push(pin7);
    const pin8 = pin.instantiateModelsToScene(n => n).rootNodes[0].getChildren()[0];
    pin8.position = pin4.position.add(pinLocations[7]);
    pins.push(pin8);
    const pin9 = pin.instantiateModelsToScene(n => n).rootNodes[0].getChildren()[0];
    pin9.position = pin5.position.add(pinLocations[8]);
    pins.push(pin9);
    const pin10 = pin.instantiateModelsToScene(n => n).rootNodes[0].getChildren()[0];
    pin10.position = pin6.position.add(pinLocations[9]);
    pins.push(pin10);
    const pinShape = new PhysicsShapeConvexHull(pin.meshes[1], this);
    // create physics aggregates
    for (const p of pins){
      const pinAggregate = new PhysicsAggregate(
        p,
        pinShape,
        { mass: poundsToKilograms(3.5) },
        this
      );
    }
    
    return pins;
  }
}

const scene = await new BowlingScene(engine).create();
await scene.whenReadyAsync();
// Register a render loop to repeatedly render the scene
engine.runRenderLoop(function () {
  scene.render();
});

// Watch for browser/canvas resize events
window.addEventListener("resize", function () {
  engine.resize();
});
