export const MANPOWER_REQUEST_BPMN_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
                  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
                  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
                  xmlns:flowable="http://flowable.org/bpmn"
                  id="Definitions_ManpowerRequest"
                  targetNamespace="http://flowable.org/bpmn20">
  <bpmn:process id="manpower-request-process" name="Permintaan SDM (Manpower Request)" isExecutable="true">
    <bpmn:startEvent id="StartEvent_Manpower" name="Pengajuan Permintaan SDM"/>
    <bpmn:sequenceFlow id="Flow_MP_Start" sourceRef="StartEvent_Manpower" targetRef="Task_DivHead"/>

    <bpmn:userTask id="Task_DivHead" name="Approval Division / Dept Head"
                   flowable:candidateGroups="manager,supervisor,superadmin">
      <bpmn:documentation>Persetujuan kepala divisi/departemen pemohon atas kebutuhan penambahan atau penggantian SDM.</bpmn:documentation>
    </bpmn:userTask>
    <bpmn:sequenceFlow id="Flow_MP_Div_Gw" sourceRef="Task_DivHead" targetRef="Gateway_DivHead"/>
    <bpmn:exclusiveGateway id="Gateway_DivHead" name="Keputusan Div/Dept Head"/>
    <bpmn:sequenceFlow id="Flow_MP_Div_OK" name="Disetujui" sourceRef="Gateway_DivHead" targetRef="Task_HRD">
      <bpmn:conditionExpression>\${approved == true}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="Flow_MP_Div_No" name="Ditolak" sourceRef="Gateway_DivHead" targetRef="End_Rejected">
      <bpmn:conditionExpression>\${approved == false}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>

    <bpmn:userTask id="Task_HRD" name="Review HRD / Talent Acquisition"
                   flowable:candidateGroups="hr,hr_manager,superadmin">
      <bpmn:documentation>Validasi MPP, struktur organisasi, dan kesiapan proses rekrutmen oleh HRD.</bpmn:documentation>
    </bpmn:userTask>
    <bpmn:sequenceFlow id="Flow_MP_HR_Gw" sourceRef="Task_HRD" targetRef="Gateway_HRD"/>
    <bpmn:exclusiveGateway id="Gateway_HRD" name="Keputusan HRD"/>
    <bpmn:sequenceFlow id="Flow_MP_HR_OK" name="Disetujui" sourceRef="Gateway_HRD" targetRef="Task_Director">
      <bpmn:conditionExpression>\${approved == true}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="Flow_MP_HR_No" name="Ditolak" sourceRef="Gateway_HRD" targetRef="End_Rejected">
      <bpmn:conditionExpression>\${approved == false}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>

    <bpmn:userTask id="Task_Director" name="Final Approval Director"
                   flowable:candidateGroups="director,superadmin">
      <bpmn:documentation>Persetujuan akhir Direksi untuk membuka lowongan di Recruitment / Job Requisition.</bpmn:documentation>
    </bpmn:userTask>
    <bpmn:sequenceFlow id="Flow_MP_Dir_Gw" sourceRef="Task_Director" targetRef="Gateway_Director"/>
    <bpmn:exclusiveGateway id="Gateway_Director" name="Keputusan Director"/>
    <bpmn:sequenceFlow id="Flow_MP_Dir_OK" name="Disetujui" sourceRef="Gateway_Director" targetRef="End_Approved">
      <bpmn:conditionExpression>\${approved == true}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="Flow_MP_Dir_No" name="Ditolak" sourceRef="Gateway_Director" targetRef="End_Rejected">
      <bpmn:conditionExpression>\${approved == false}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>

    <bpmn:endEvent id="End_Approved" name="Disetujui (Siap Rekrut)"/>
    <bpmn:endEvent id="End_Rejected" name="Permintaan SDM Ditolak"/>
  </bpmn:process>

  <bpmndi:BPMNDiagram id="BPMNDiagram_Manpower">
    <bpmndi:BPMNPlane id="BPMNPlane_Manpower" bpmnElement="manpower-request-process">
      <bpmndi:BPMNShape id="StartEvent_Manpower_di" bpmnElement="StartEvent_Manpower"><dc:Bounds x="80" y="162" width="36" height="36"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_DivHead_di" bpmnElement="Task_DivHead"><dc:Bounds x="170" y="140" width="160" height="80"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Gateway_DivHead_di" bpmnElement="Gateway_DivHead" isMarkerVisible="true"><dc:Bounds x="370" y="155" width="50" height="50"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_HRD_di" bpmnElement="Task_HRD"><dc:Bounds x="470" y="140" width="160" height="80"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Gateway_HRD_di" bpmnElement="Gateway_HRD" isMarkerVisible="true"><dc:Bounds x="670" y="155" width="50" height="50"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_Director_di" bpmnElement="Task_Director"><dc:Bounds x="770" y="140" width="160" height="80"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Gateway_Director_di" bpmnElement="Gateway_Director" isMarkerVisible="true"><dc:Bounds x="970" y="155" width="50" height="50"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="End_Approved_di" bpmnElement="End_Approved"><dc:Bounds x="1080" y="162" width="36" height="36"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="End_Rejected_di" bpmnElement="End_Rejected"><dc:Bounds x="670" y="300" width="36" height="36"/></bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="Flow_MP_Start_di" bpmnElement="Flow_MP_Start">
        <di:waypoint x="116" y="180"/><di:waypoint x="170" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_MP_Div_Gw_di" bpmnElement="Flow_MP_Div_Gw">
        <di:waypoint x="330" y="180"/><di:waypoint x="370" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_MP_Div_OK_di" bpmnElement="Flow_MP_Div_OK">
        <di:waypoint x="420" y="180"/><di:waypoint x="470" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_MP_Div_No_di" bpmnElement="Flow_MP_Div_No">
        <di:waypoint x="395" y="205"/><di:waypoint x="395" y="318"/><di:waypoint x="670" y="318"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_MP_HR_Gw_di" bpmnElement="Flow_MP_HR_Gw">
        <di:waypoint x="630" y="180"/><di:waypoint x="670" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_MP_HR_OK_di" bpmnElement="Flow_MP_HR_OK">
        <di:waypoint x="720" y="180"/><di:waypoint x="770" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_MP_HR_No_di" bpmnElement="Flow_MP_HR_No">
        <di:waypoint x="695" y="205"/><di:waypoint x="695" y="252"/><di:waypoint x="688" y="252"/><di:waypoint x="688" y="300"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_MP_Dir_Gw_di" bpmnElement="Flow_MP_Dir_Gw">
        <di:waypoint x="930" y="180"/><di:waypoint x="970" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_MP_Dir_OK_di" bpmnElement="Flow_MP_Dir_OK">
        <di:waypoint x="1020" y="180"/><di:waypoint x="1080" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_MP_Dir_No_di" bpmnElement="Flow_MP_Dir_No">
        <di:waypoint x="995" y="205"/><di:waypoint x="995" y="318"/><di:waypoint x="706" y="318"/>
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;

export const DEFAULT_MANPOWER_FORMS = {
  StartEvent_Manpower: {
    elementId: 'StartEvent_Manpower',
    elementName: 'Pengajuan Permintaan SDM',
    elementType: 'bpmn:StartEvent',
    title: 'Formulir Permintaan SDM (Manpower Request)',
    description: 'Pengajuan penambahan atau penggantian SDM lintas divisi',
    decisionType: 'none',
    fields: [
      { id: 'division', label: 'Divisi', type: 'text', required: true },
      { id: 'department', label: 'Departemen', type: 'text', required: false },
      { id: 'positionTitle', label: 'Nama Posisi / Jabatan', type: 'text', required: true },
      { id: 'headcount', label: 'Jumlah Kebutuhan (Orang)', type: 'number', required: true },
      { id: 'employmentType', label: 'Status Kepegawaian', type: 'dropdown', required: true, options: 'PKWTT / Tetap, PKWT / Kontrak, Magang / Freelance, Outsource' },
      { id: 'requestReason', label: 'Alasan Permintaan', type: 'dropdown', required: true, options: 'Penambahan Baru (Expansion), Penggantian Resign (Replacement), Proyek Khusus' },
      { id: 'justification', label: 'Justifikasi Kebutuhan', type: 'textarea', required: false },
    ],
  },
  Task_DivHead: {
    elementId: 'Task_DivHead',
    elementName: 'Approval Division / Dept Head',
    elementType: 'bpmn:UserTask',
    title: 'Persetujuan Kepala Divisi / Departemen',
    description: 'Validasi kebutuhan tim dan beban kerja oleh kepala divisi',
    decisionType: 'approval',
    fields: [
      { id: 'note', label: 'Catatan Division Head', type: 'textarea', required: false },
    ],
  },
  Task_HRD: {
    elementId: 'Task_HRD',
    elementName: 'Review HRD / Talent Acquisition',
    elementType: 'bpmn:UserTask',
    title: 'Review MPP & Kesiapan Rekrutmen (HRD)',
    description: 'Validasi struktur organisasi, MPP, dan kesiapan rekrutmen',
    decisionType: 'approval',
    fields: [
      { id: 'note', label: 'Catatan HRD / TA', type: 'textarea', required: false },
    ],
  },
  Task_Director: {
    elementId: 'Task_Director',
    elementName: 'Final Approval Director',
    elementType: 'bpmn:UserTask',
    title: 'Persetujuan Akhir Direksi',
    description: 'Otorisasi akhir untuk membuka Job Requisition di modul Recruitment',
    decisionType: 'approval',
    fields: [
      { id: 'note', label: 'Catatan Direksi', type: 'textarea', required: false },
    ],
  },
};

