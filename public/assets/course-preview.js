import catalogue from './academy-index.js';

// Title breaks double as the two lines on the share artwork.
const cards={
 'annotation':['Multimodal','Data Annotation','How does AI learn what it sees?','Practise labelling images and text. Learn what to do when two labels both seem right.','image'],
 'foundations':['AI Data Services','Foundations','How does raw data become AI training data?','Follow a real-world data workflow from the first brief to quality review and delivery.','chart'],
 'video-capture':['Video & Egocentric','Data Collection','Capture video that AI teams can use','Plan a first-person shoot, spot unusable clips and prepare a collection for review.','video'],
 'speech-transcription':['Speech Collection','& Transcription','Turn recordings into accurate transcripts','Record clear speech, apply a transcription guide and check timestamps against the audio.','audio'],
 'human-evaluation':['Human Evaluation','of AI Outputs','Which AI response is better?','Compare AI answers side by side, test difficult scenarios and defend your ratings with evidence.','text'],
 'quality-governance':['Dataset QA, Privacy','& Delivery','Catch data issues before delivery','Review a dataset, flag privacy risks and reconcile files against a client brief.','chart'],
 'image-detection':['Image Classification','& Bounding Boxes','Teach AI where to look','Classify an image, pick out the objects that count and draw precise bounding boxes around them.','image'],
 'segmentation':['Polygons, Masks','& Segmentation','Trace objects beyond the bounding box','Practise drawing boundaries and choosing the right mask for each image annotation task.','image'],
 'tracking-pose':['Video Tracking,','Events & Keypoints','Track motion frame by frame','Follow an object through a clip, mark when an action starts and ends, and label visible joints.','video'],
 'text-annotation':['Text Classification,','Entities & Relations','Turn sentences into structured data','Tag names and places, classify text and map relationships between entities.','text'],
 'audio-annotation':['Audio Events,','Diarization & Alignment','Who spoke, and when?','Mark speaker changes, label sounds and align a transcript with its recording.','audio'],
 'ocr-documents':['Document, OCR &','Table Annotation','Turn scanned pages into usable data','Identify page layouts, transcribe fields and keep rows and columns intact.','text'],
 'lidar-annotation':['3D Point Cloud','& LiDAR Annotation','Find objects in a cloud of points','Place 3D boxes around objects and document uncertainty when sensor readings are sparse.','cube'],
 'preference-labeling':['LLM Preference,','Ranking & Safety Labels','Learn to rank AI responses','Use a scoring guide to compare model outputs, flag safety issues and resolve disagreements.','text'],
 'time-series':['Time-Series, Events','& Sensor Signals','Spot the unusual signal','Read sensor traces, label time intervals and flag anomalies across synchronised data.','audio'],
 'classroom':['Practical AI','Data Skills','Build practical AI data skills','Explore the course outline, practise with guided exercises and check your skills.','chart'],
};
export function preview(id){
 const item=catalogue[id];
 const [first,second,hook,outcome,art]=Object.hasOwn(cards,id)?cards[id]:cards.classroom;
 const title=item?.title||'Vetella Academy';
 const minutes=item?.minutes||0;
 const duration=[Math.floor(minutes/60)+'h',minutes%60+'m'].filter(t=>!t.startsWith('0')).join(' ');
 const facts=item?item.lessons+' lessons · '+duration:'Self-paced course';
 return {title,first,second,hook,outcome,art,facts,
   headline:hook+' | '+title+(item?' · Vetella Academy':''),
   description:outcome+' '+facts+'. Pass to earn a shareable certificate. View the course.',
   alt:title+' · '+facts+' · Earn a certificate on completion · View course at vetelladata.com',
   image:'/assets/course-cards/'+(item?id:'classroom')+'-v1.jpg'};
}
export function coursePreview(id){
 const slug=id.slice('academy/'.length);
 return id.startsWith('academy/')&&(Object.hasOwn(catalogue,slug)||slug==='classroom')?preview(slug):null;
}
