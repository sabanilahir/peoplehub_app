export const PETTY_CASH_BPMN_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
                  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
                  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
                  xmlns:flowable="http://flowable.org/bpmn"
                  id="Definitions_PettyCash"
                  targetNamespace="http://flowable.org/bpmn20">
  <bpmn:process id="petty-cash-process" name="Pengajuan &amp; Approval Petty Cash (GA &amp; Sales)" isExecutable="true">
    <bpmn:startEvent id="StartEvent_PettyCash" name="Pengajuan Petty Cash"/>
    <bpmn:sequenceFlow id="Flow_PC_Start" sourceRef="StartEvent_PettyCash" targetRef="Task_DeptHead"/>

    <bpmn:userTask id="Task_DeptHead" name="Approval Dept Head (GA / Sales)"
                   flowable:candidateGroups="manager,supervisor,hr_manager,superadmin">
      <bpmn:documentation>Persetujuan Kepala Departemen GA atau Sales atas kebutuhan operasional petty cash.</bpmn:documentation>
    </bpmn:userTask>
    <bpmn:sequenceFlow id="Flow_PC_DeptHead_Gw" sourceRef="Task_DeptHead" targetRef="Gateway_DeptHead"/>
    <bpmn:exclusiveGateway id="Gateway_DeptHead" name="Keputusan Dept Head"/>
    <bpmn:sequenceFlow id="Flow_PC_DeptHead_OK" name="Disetujui" sourceRef="Gateway_DeptHead" targetRef="Task_FinanceVerify">
      <bpmn:conditionExpression>\${approved == true}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="Flow_PC_DeptHead_No" name="Ditolak" sourceRef="Gateway_DeptHead" targetRef="End_Rejected">
      <bpmn:conditionExpression>\${approved == false}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>

    <bpmn:userTask id="Task_FinanceVerify" name="Verifikasi Finance"
                   flowable:candidateGroups="hr_manager,admin,superadmin">
      <bpmn:documentation>Verifikasi nominal, bukti/estimasi, dan ketersediaan saldo Petty Cash departemen.</bpmn:documentation>
    </bpmn:userTask>
    <bpmn:sequenceFlow id="Flow_PC_Fin_Gw" sourceRef="Task_FinanceVerify" targetRef="Gateway_Finance"/>
    <bpmn:exclusiveGateway id="Gateway_Finance" name="Keputusan Finance"/>
    <bpmn:sequenceFlow id="Flow_PC_Fin_OK" name="Disetujui" sourceRef="Gateway_Finance" targetRef="Task_Disbursement">
      <bpmn:conditionExpression>\${approved == true}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="Flow_PC_Fin_No" name="Ditolak" sourceRef="Gateway_Finance" targetRef="End_Rejected">
      <bpmn:conditionExpression>\${approved == false}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>

    <bpmn:userTask id="Task_Disbursement" name="Pencairan Dana &amp; Tambah Saldo"
                   flowable:candidateGroups="hr_manager,admin,superadmin">
      <bpmn:documentation>Pencairan dana petty cash dan penambahan saldo PettyCashFund secara otomatis.</bpmn:documentation>
    </bpmn:userTask>
    <bpmn:sequenceFlow id="Flow_PC_Disb_End" sourceRef="Task_Disbursement" targetRef="End_Disbursed"/>

    <bpmn:endEvent id="End_Disbursed" name="Dana Cair (Saldo Bertambah)"/>
    <bpmn:endEvent id="End_Rejected" name="Pengajuan Ditolak"/>
  </bpmn:process>

  <bpmndi:BPMNDiagram id="BPMNDiagram_PettyCash">
    <bpmndi:BPMNPlane id="BPMNPlane_PettyCash" bpmnElement="petty-cash-process">
      <bpmndi:BPMNShape id="StartEvent_PettyCash_di" bpmnElement="StartEvent_PettyCash"><dc:Bounds x="80" y="162" width="36" height="36"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_DeptHead_di" bpmnElement="Task_DeptHead"><dc:Bounds x="170" y="140" width="160" height="80"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Gateway_DeptHead_di" bpmnElement="Gateway_DeptHead" isMarkerVisible="true"><dc:Bounds x="370" y="155" width="50" height="50"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_FinanceVerify_di" bpmnElement="Task_FinanceVerify"><dc:Bounds x="470" y="140" width="160" height="80"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Gateway_Finance_di" bpmnElement="Gateway_Finance" isMarkerVisible="true"><dc:Bounds x="670" y="155" width="50" height="50"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_Disbursement_di" bpmnElement="Task_Disbursement"><dc:Bounds x="770" y="140" width="160" height="80"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="End_Disbursed_di" bpmnElement="End_Disbursed"><dc:Bounds x="980" y="162" width="36" height="36"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="End_Rejected_di" bpmnElement="End_Rejected"><dc:Bounds x="530" y="290" width="36" height="36"/></bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="Flow_PC_Start_di" bpmnElement="Flow_PC_Start">
        <di:waypoint x="116" y="180"/><di:waypoint x="170" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_PC_DeptHead_Gw_di" bpmnElement="Flow_PC_DeptHead_Gw">
        <di:waypoint x="330" y="180"/><di:waypoint x="370" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_PC_DeptHead_OK_di" bpmnElement="Flow_PC_DeptHead_OK">
        <di:waypoint x="420" y="180"/><di:waypoint x="470" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_PC_DeptHead_No_di" bpmnElement="Flow_PC_DeptHead_No">
        <di:waypoint x="395" y="205"/><di:waypoint x="395" y="308"/><di:waypoint x="530" y="308"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_PC_Fin_Gw_di" bpmnElement="Flow_PC_Fin_Gw">
        <di:waypoint x="630" y="180"/><di:waypoint x="670" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_PC_Fin_OK_di" bpmnElement="Flow_PC_Fin_OK">
        <di:waypoint x="720" y="180"/><di:waypoint x="770" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_PC_Fin_No_di" bpmnElement="Flow_PC_Fin_No">
        <di:waypoint x="695" y="205"/><di:waypoint x="695" y="308"/><di:waypoint x="566" y="308"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_PC_Disb_End_di" bpmnElement="Flow_PC_Disb_End">
        <di:waypoint x="930" y="180"/><di:waypoint x="980" y="180"/>
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;

export const DEFAULT_PETTY_CASH_FORMS = {
  StartEvent_PettyCash: {
    elementId: 'StartEvent_PettyCash',
    elementName: 'Pengajuan Petty Cash',
    elementType: 'bpmn:StartEvent',
    title: 'Formulir Pengajuan Petty Cash (GA & Sales)',
    description: 'Diisi oleh pemohon operasional GA atau Sales Dept',
    decisionType: 'none',
    fields: [
      { id: 'department', label: 'Departemen', type: 'dropdown', required: true, options: 'GA, SALES' },
      { id: 'category', label: 'Kategori Keperluan', type: 'dropdown', required: true, options: 'Servis Mobil, Bayar Orang / Jasa, Operasional Sales, BBM & Tol, Perlengkapan Kantor, Lainnya' },
      { id: 'title', label: 'Judul Keperluan', type: 'text', required: true },
      { id: 'amount', label: 'Nominal (Rp)', type: 'number', required: true },
      { id: 'vehiclePlate', label: 'No. Polisi (Khusus Servis Mobil)', type: 'text', required: false },
      { id: 'neededDate', label: 'Tanggal Dibutuhkan', type: 'date', required: true },
      { id: 'description', label: 'Rincian Keterangan', type: 'textarea', required: false },
    ],
  },
  Task_DeptHead: {
    elementId: 'Task_DeptHead',
    elementName: 'Approval Dept Head (GA / Sales)',
    elementType: 'bpmn:UserTask',
    title: 'Persetujuan Kepala Departemen',
    description: 'Validasi urgensi dan keperluan operasional departemen',
    decisionType: 'approval',
    fields: [
      { id: 'note', label: 'Catatan Dept Head', type: 'textarea', required: false },
    ],
  },
  Task_FinanceVerify: {
    elementId: 'Task_FinanceVerify',
    elementName: 'Verifikasi Finance',
    elementType: 'bpmn:UserTask',
    title: 'Verifikasi Finance & Saldo Petty Cash',
    description: 'Cek kesesuaian nominal dan saldo kas kecil departemen',
    decisionType: 'approval',
    fields: [
      { id: 'note', label: 'Catatan Finance', type: 'textarea', required: false },
    ],
  },
  Task_Disbursement: {
    elementId: 'Task_Disbursement',
    elementName: 'Pencairan Dana & Potong Saldo',
    elementType: 'bpmn:UserTask',
    title: 'Pencairan Dana Petty Cash',
    description: 'Konfirmasi pencairan dana dan pemotongan saldo PettyCashFund',
    decisionType: 'approval',
    fields: [
      { id: 'note', label: 'Bukti / Referensi Pencairan', type: 'text', required: false },
    ],
  },
};

